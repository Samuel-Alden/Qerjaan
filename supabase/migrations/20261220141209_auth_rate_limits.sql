-- M20 PR A: app-level limits on sign-in, sign-up, password reset and resend
-- (SECURITY_AND_PRIVACY §8.1 known gap). Supabase Auth only sees the app
-- server's IP, so its own per-IP limits are shared by everyone; these limits
-- are keyed by the visitor's IP (from the hosting provider) and by email.
--
-- Only the app server may call this (service role, from one server-only
-- module): a function anyone could call would let them use up another
-- person's limit. Subjects are SHA-256 hashes, never raw emails or IPs.

-- Only attempts that got past the CAPTCHA are counted (security review):
-- the app first asks whether a request is within the limits (p_charge
-- false, nothing is counted), sends it to Supabase Auth, which verifies the
-- CAPTCHA, and only then charges it (p_charge true). For sign-in only failed
-- passwords are charged, so successes on a shared mobile IP never add up,
-- and a bot without a solved CAPTCHA cannot use up someone's limit.

insert into public.app_config (key, value, description) values
  ('auth_sign_in_per_email_15m', '10', 'Failed sign-ins per email per 15 minutes (M20).'),
  ('auth_sign_in_per_ip_15m', '50', 'Failed sign-ins per visitor IP per 15 minutes (M20).'),
  ('auth_sign_up_per_ip_hour', '20', 'Sign-ups per visitor IP per hour (M20).'),
  ('auth_email_per_email_hour', '5', 'Reset and resend emails per address per hour (M20).'),
  ('auth_email_per_ip_hour', '20', 'Reset and resend emails per visitor IP per hour (M20).');

create function private.auth_limit_count(p_bucket text, p_subject text, p_window interval)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(count), 0)::integer from private.rate_limits
  where bucket = p_bucket and subject = p_subject
    and window_start = to_timestamp(
      (floor(extract(epoch from now()))::bigint / extract(epoch from p_window)::bigint)
      * extract(epoch from p_window)::bigint)
$$;

revoke all on function private.auth_limit_count(text, text, interval) from public, anon, authenticated;

-- p_charge false: true when the attempt is within the limits (nothing is
-- counted). p_charge true: counts one attempt and returns true.
create function public.consume_auth_rate_limit(
  p_action text,
  p_email_hash text default null,
  p_ip_hash text default null,
  p_charge boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email_limit integer;
  v_ip_limit integer;
  v_window interval;
begin
  if p_action not in ('sign_in', 'sign_up', 'email') then
    raise exception 'INVALID_ACTION' using errcode = '22023';
  end if;
  if (p_email_hash is not null and p_email_hash !~ '^[0-9a-f]{64}$')
     or (p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{64}$') then
    raise exception 'INVALID_SUBJECT' using errcode = '22023';
  end if;
  -- The app always sends an IP subject (a shared "unknown" one if the host
  -- gave none), so a missing IP never means "no limit".
  if p_ip_hash is null then
    raise exception 'INVALID_SUBJECT' using errcode = '22023';
  end if;

  case p_action
    when 'sign_in' then
      v_email_limit := private.config_int('auth_sign_in_per_email_15m');
      v_ip_limit := private.config_int('auth_sign_in_per_ip_15m');
      v_window := interval '15 minutes';
    when 'sign_up' then
      v_email_limit := null;
      v_ip_limit := private.config_int('auth_sign_up_per_ip_hour');
      v_window := interval '1 hour';
    else
      v_email_limit := private.config_int('auth_email_per_email_hour');
      v_ip_limit := private.config_int('auth_email_per_ip_hour');
      v_window := interval '1 hour';
  end case;

  if p_charge then
    if p_email_hash is not null and v_email_limit is not null then
      perform private.consume_rate_limit('auth_' || p_action || '_email', p_email_hash, 1, v_email_limit, v_window);
    end if;
    perform private.consume_rate_limit('auth_' || p_action || '_ip', p_ip_hash, 1, v_ip_limit, v_window);
    return true;
  end if;

  return private.auth_limit_count('auth_' || p_action || '_ip', p_ip_hash, v_window) < v_ip_limit
     and (p_email_hash is null or v_email_limit is null
          or private.auth_limit_count('auth_' || p_action || '_email', p_email_hash, v_window) < v_email_limit);
end;
$$;

revoke all on function public.consume_auth_rate_limit(text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.consume_auth_rate_limit(text, text, text, boolean) to service_role;
