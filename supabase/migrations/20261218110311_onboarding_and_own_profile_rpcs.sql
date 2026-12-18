-- M3 PR B: onboarding and own-profile RPCs (ADR-3: state changes are RPCs).
--
-- Error codes (docs/ARCHITECTURE.md §9):
--   42501 NOT_AUTHENTICATED
--   QJ403 EMAIL_NOT_CONFIRMED
--   QJ409 ALREADY_ONBOARDED
--   QJ422 AGE_ATTESTATION_REQUIRED
--   22023 invalid argument (display name, timezone)

-- Current age-policy version recorded with each attestation (PRD §3.3, OQ-11).
create function private.age_policy_version()
returns text
language sql
immutable
set search_path = ''
as $$ select '18plus-v1' $$;
revoke all on function private.age_policy_version() from public, anon, authenticated;

-- Creates the caller's one and only profile. The caller is always auth.uid();
-- no user id is accepted from the client.
create function public.complete_onboarding(
  p_account_type public.account_type,
  p_display_name text,
  p_timezone text,
  p_age_attested boolean,
  p_is_client_enabled boolean,
  p_is_worker_enabled boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_confirmed_at timestamptz;
  v_display_name text := btrim(coalesce(p_display_name, ''));
  v_profile_id uuid;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select u.email_confirmed_at into v_confirmed_at
  from auth.users u
  where u.id = v_user_id;

  if v_confirmed_at is null then
    raise exception 'EMAIL_NOT_CONFIRMED' using errcode = 'QJ403';
  end if;

  if p_age_attested is distinct from true then
    raise exception 'AGE_ATTESTATION_REQUIRED' using errcode = 'QJ422';
  end if;

  if p_account_type is null then
    raise exception 'ACCOUNT_TYPE_REQUIRED' using errcode = '22023';
  end if;

  if char_length(v_display_name) not between 2 and 80 then
    raise exception 'INVALID_DISPLAY_NAME' using errcode = '22023';
  end if;

  if exists (select 1 from public.profiles p where p.owner_user_id = v_user_id) then
    raise exception 'ALREADY_ONBOARDED' using errcode = 'QJ409';
  end if;

  begin
    insert into public.profiles (
      owner_user_id, account_type, display_name, timezone,
      is_client_enabled, is_worker_enabled, contact_verified_at
    ) values (
      v_user_id, p_account_type, v_display_name,
      coalesce(nullif(btrim(p_timezone), ''), 'Asia/Jakarta'),
      coalesce(p_is_client_enabled, false), coalesce(p_is_worker_enabled, false),
      v_confirmed_at
    )
    returning id into v_profile_id;
  exception
    when unique_violation then
      -- Two concurrent onboarding calls: the loser gets the same error.
      raise exception 'ALREADY_ONBOARDED' using errcode = 'QJ409';
  end;

  insert into public.profile_private (profile_id, age_attested_at, age_policy_version)
  values (v_profile_id, now(), private.age_policy_version());

  if p_account_type = 'business' then
    insert into public.business_details (profile_id) values (v_profile_id);
  end if;

  return v_profile_id;
end;
$$;

revoke all on function public.complete_onboarding(
  public.account_type, text, text, boolean, boolean, boolean
) from public, anon, authenticated;
grant execute on function public.complete_onboarding(
  public.account_type, text, text, boolean, boolean, boolean
) to authenticated;

-- The caller's own profile with owner-only fields, or no row before
-- onboarding. Saves the app from needing owner_user_id (not API-readable).
create function public.get_my_profile()
returns table (
  id uuid,
  account_type public.account_type,
  display_name text,
  bio text,
  avatar_path text,
  area_label text,
  timezone text,
  status public.profile_status,
  is_client_enabled boolean,
  is_worker_enabled boolean,
  contact_verified_at timestamptz,
  business_verification_state public.business_verification_state,
  age_attested_at timestamptz,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.account_type, p.display_name, p.bio, p.avatar_path, p.area_label,
    p.timezone, p.status, p.is_client_enabled, p.is_worker_enabled,
    p.contact_verified_at, b.verification_state, pp.age_attested_at, p.created_at
  from public.profiles p
  left join public.business_details b on b.profile_id = p.id
  left join public.profile_private pp on pp.profile_id = p.id
  where p.owner_user_id = (select auth.uid());
$$;

revoke all on function public.get_my_profile() from public, anon, authenticated;
grant execute on function public.get_my_profile() to authenticated;
