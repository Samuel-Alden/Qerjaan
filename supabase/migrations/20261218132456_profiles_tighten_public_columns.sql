-- M3 PR B security review fixes.
--
-- M1: the column grants on profiles let anyone read the exact signup and
-- email-confirmation instants and the timezone through the Data API, although
-- public_profiles deliberately shows only a flag and a month. The coarse values
-- are now stored columns, and the exact ones are no longer publicly readable.
-- (The owner still reads them through get_my_profile().)
--
-- L1: business verification method and time are not public; only the state is.
--
-- L2: business_details rows may only belong to business profiles.

alter table public.profiles
  add column is_contact_verified boolean
    generated always as (contact_verified_at is not null) stored,
  add column member_since timestamptz
    generated always as (
      date_trunc('month', created_at at time zone 'UTC') at time zone 'UTC'
    ) stored;

revoke select (contact_verified_at, created_at, timezone)
  on public.profiles from anon, authenticated;
grant select (is_contact_verified, member_since)
  on public.profiles to anon, authenticated;

create or replace view public.public_profiles
with (security_invoker = true)
as
select
  p.id,
  p.account_type,
  p.display_name,
  p.bio,
  p.avatar_path,
  p.area_label,
  p.is_client_enabled,
  p.is_worker_enabled,
  p.is_contact_verified,
  b.verification_state as business_verification_state,
  p.completed_engagements_count,
  p.member_since
from public.profiles p
left join public.business_details b on b.profile_id = p.id
where p.status = 'active';

revoke select (verification_method, verified_at)
  on public.business_details from anon, authenticated;

create function private.check_business_details_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = new.profile_id and p.account_type = 'business'
  ) then
    raise exception 'NOT_A_BUSINESS_PROFILE' using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function private.check_business_details_profile()
  from public, anon, authenticated;

create trigger check_business_profile
  before insert or update of profile_id on public.business_details
  for each row execute function private.check_business_details_profile();
