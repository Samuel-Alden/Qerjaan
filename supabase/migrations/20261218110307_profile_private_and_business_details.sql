-- M3 PR B: owner-only profile data and business verification state
-- (docs/DATA_MODEL.md §3.1, ADR-8, OQ-11).

-- Owner-only data, in its own table because RLS cannot hide single columns.
-- 18+ is an attestation with its policy version; no date of birth (OQ-11).
-- Terms acceptance stays empty until the policy pages exist (M19).
-- No phone number column: not needed yet (data minimisation).
create table public.profile_private (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  age_attested_at timestamptz not null,
  age_policy_version text not null check (age_policy_version ~ '^[a-z0-9-]{1,32}$'),
  terms_accepted_version text check (char_length(terms_accepted_version) <= 32),
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((terms_accepted_version is null) = (terms_accepted_at is null))
);

comment on table public.profile_private is
  'Owner-only profile data (age attestation, terms acceptance). Written only by RPCs.';

create trigger set_updated_at
  before update on public.profile_private
  for each row execute function private.set_updated_at();

alter table public.profile_private enable row level security;

grant select on public.profile_private to authenticated;

create policy profile_private_select_own
  on public.profile_private
  for select
  to authenticated
  using (profile_id = (select private.current_profile_id()));

-- Business verification state (PRD §5.1 step 7, PRD-5 still open).
-- The profile's display_name is the business name. Only staff can change the
-- state (M18); the badge never claims more than was checked.
create type public.business_verification_state as enum
  ('unverified', 'pending', 'verified', 'rejected');

create table public.business_details (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  verification_state public.business_verification_state not null default 'unverified',
  verification_method text check (char_length(verification_method) <= 200),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((verification_state = 'verified') = (verified_at is not null))
);

comment on table public.business_details is
  'Verification state of business profiles. Public; changed only by staff (M18).';

create trigger set_updated_at
  before update on public.business_details
  for each row execute function private.set_updated_at();

alter table public.business_details enable row level security;

grant select (profile_id, verification_state, verification_method, verified_at)
  on public.business_details to anon, authenticated;

-- Visible when the profile itself is visible to the caller.
create policy business_details_select_visible_profile
  on public.business_details
  for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = business_details.profile_id
    )
  );
