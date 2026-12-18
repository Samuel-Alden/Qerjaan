-- M3 PR B: public identity (docs/DATA_MODEL.md §3.1, ADR-6).
--
-- One profile per auth user in the MVP. Rows are created only by
-- public.complete_onboarding(). Privacy is enforced with column-level grants:
-- anon/authenticated can read only the public columns of active profiles;
-- `owner_user_id` is never readable through the Data API.

create type public.account_type as enum ('individual', 'business');
create type public.profile_status as enum ('active', 'deactivated', 'suspended');

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users (id) on delete restrict,
  account_type public.account_type not null,
  display_name text not null
    check (display_name = btrim(display_name) and char_length(display_name) between 2 and 80),
  bio text check (char_length(bio) <= 2000),
  avatar_path text check (char_length(avatar_path) <= 512),
  area_label text check (char_length(area_label) <= 80),
  timezone text not null default 'Asia/Jakarta',
  status public.profile_status not null default 'active',
  is_client_enabled boolean not null default false,
  is_worker_enabled boolean not null default false,
  -- Contact (email) verification only; never identity verification (PRD §9.1).
  contact_verified_at timestamptz,
  completed_engagements_count integer not null default 0
    check (completed_engagements_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Public identity (one per user in the MVP). owner_user_id is not readable via the API.';

create index profiles_active_idx on public.profiles (created_at) where status = 'active';

create trigger set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Timezone must be a real IANA name (rendering uses it; ADR-12).
create function private.validate_profile_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'INVALID_TIMEZONE' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_profile_timezone() from public, anon, authenticated;

create trigger validate_timezone
  before insert or update of timezone on public.profiles
  for each row execute function private.validate_profile_timezone();

-- The caller's profile id, or null. Used by RLS policies and RPCs.
create function private.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.profiles p where p.owner_user_id = (select auth.uid());
$$;
revoke all on function private.current_profile_id() from public, anon, authenticated;
grant execute on function private.current_profile_id() to authenticated;

-- Keep contact_verified_at in step with Supabase Auth's email confirmation.
create function private.sync_contact_verified()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set contact_verified_at = new.email_confirmed_at
  where owner_user_id = new.id
    and contact_verified_at is distinct from new.email_confirmed_at;
  return new;
end;
$$;
revoke all on function private.sync_contact_verified() from public, anon, authenticated;

create trigger sync_contact_verified
  after update of email_confirmed_at on auth.users
  for each row execute function private.sync_contact_verified();

-- Access -------------------------------------------------------------------

alter table public.profiles enable row level security;

-- Public columns only. owner_user_id and updated_at are deliberately absent.
grant select (
  id, account_type, display_name, bio, avatar_path, area_label, timezone,
  status, is_client_enabled, is_worker_enabled, contact_verified_at,
  completed_engagements_count, created_at
) on public.profiles to anon, authenticated;

-- What a user may change about their own profile. Status, account type,
-- verification and counters are not client-writable.
grant update (display_name, bio, timezone, is_client_enabled, is_worker_enabled)
  on public.profiles to authenticated;

create policy profiles_select_active
  on public.profiles
  for select
  to anon, authenticated
  using (status = 'active');

create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (owner_user_id = (select auth.uid()));

create policy profiles_select_moderator
  on public.profiles
  for select
  to authenticated
  using ((select private.is_moderator()));

create policy profiles_update_own_active
  on public.profiles
  for update
  to authenticated
  using (owner_user_id = (select auth.uid()) and status = 'active')
  with check (owner_user_id = (select auth.uid()) and status = 'active');
