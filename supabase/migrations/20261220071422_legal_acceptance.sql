-- M19 (MOD-06): recording acceptance of the Terms and Privacy Notice.
--
-- The current version lives in app_config ('legal_version'). New users accept
-- at onboarding; anyone whose accepted version differs is asked again before
-- the dashboard (approved 2026-12-20). Acceptance is stored privately in
-- profile_private (terms_accepted_version / terms_accepted_at, M3).
--
-- Error codes:
--   42501 NOT_AUTHENTICATED
--   P0002 PROFILE_NOT_FOUND
--   QJ409 LEGAL_VERSION_MISMATCH (the text changed since it was shown)

insert into public.app_config (key, value, description) values
  ('legal_version', '"2026-12-20-draft"',
   'Version of the Terms and Privacy Notice users must accept (M19). Changing it asks everyone again.');

create function private.legal_version()
returns text
language sql
stable
security definer
set search_path = ''
as $$ select value #>> '{}' from public.app_config where key = 'legal_version' $$;

revoke all on function private.legal_version() from public, anon, authenticated;

-- The caller's acceptance status. No row before onboarding. Works for any
-- profile status (a suspended user can still read and accept the terms).
create function public.get_my_legal_status()
returns table (
  current_version text,
  accepted_version text,
  accepted_at timestamptz,
  needs_acceptance boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_current text := private.legal_version();
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  return query
  select v_current, pp.terms_accepted_version, pp.terms_accepted_at,
         pp.terms_accepted_version is distinct from v_current
  from public.profiles p
  join public.profile_private pp on pp.profile_id = p.id
  where p.owner_user_id = auth.uid();
end;
$$;

revoke all on function public.get_my_legal_status() from public, anon, authenticated;
grant execute on function public.get_my_legal_status() to authenticated;

-- Records that the caller accepted the version they were shown. A version
-- other than the current one is refused, so nobody "accepts" a text they
-- did not see.
create function public.accept_legal_terms(p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current text := private.legal_version();
  v_profile_id uuid;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  select p.id into v_profile_id from public.profiles p where p.owner_user_id = auth.uid();
  if v_profile_id is null then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_current is null or p_version is distinct from v_current then
    raise exception 'LEGAL_VERSION_MISMATCH' using errcode = 'QJ409';
  end if;
  update public.profile_private
  set terms_accepted_version = v_current, terms_accepted_at = now()
  where profile_id = v_profile_id;
end;
$$;

revoke all on function public.accept_legal_terms(text) from public, anon, authenticated;
grant execute on function public.accept_legal_terms(text) to authenticated;

-- The public policy pages list the categories that are restricted or
-- prohibited, so the published rules always match what the app enforces.
create function public.get_policy_categories()
returns table (
  name text,
  policy_status public.policy_status
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.name_id, c.policy_status from public.categories c
  where c.policy_status in ('restricted', 'prohibited')
  order by c.policy_status desc, c.sort_order, c.name_id
$$;

revoke all on function public.get_policy_categories() from public, anon, authenticated;
grant execute on function public.get_policy_categories() to anon, authenticated;
