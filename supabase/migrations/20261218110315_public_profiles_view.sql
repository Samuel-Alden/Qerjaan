-- M3 PR B: public read model for profiles (docs/DATA_MODEL.md §4).
--
-- An invoker view: it runs with the caller's privileges, so the column
-- grants and RLS on profiles/business_details still apply. It only reshapes
-- public data: a verified flag instead of the timestamp, and the month the
-- member joined instead of the exact time.

create view public.public_profiles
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
  (p.contact_verified_at is not null) as is_contact_verified,
  b.verification_state as business_verification_state,
  p.completed_engagements_count,
  date_trunc('month', p.created_at) as member_since
from public.profiles p
left join public.business_details b on b.profile_id = p.id
where p.status = 'active';

comment on view public.public_profiles is
  'Public profile fields of active profiles. Invoker view: base-table grants and RLS apply.';

grant select on public.public_profiles to anon, authenticated;
