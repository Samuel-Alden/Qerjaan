-- OQ-23 (approved 2026-12-18): the default timezone is WITA (Asia/Makassar),
-- the zone of the Balikpapan pilot, instead of WIB (Asia/Jakarta).
-- Existing profiles keep the timezone they chose.

alter table public.profiles alter column timezone set default 'Asia/Makassar';

-- Same function as before; only the fallback for an empty timezone changes.
-- create or replace keeps the existing grants (authenticated only).
create or replace function public.complete_onboarding(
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
      coalesce(nullif(btrim(p_timezone), ''), 'Asia/Makassar'),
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
