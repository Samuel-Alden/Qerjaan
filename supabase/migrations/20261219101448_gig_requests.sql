-- M9 (GIG-01, GIG-02): gig requests.
--
-- Product owner decisions (2026-12-19):
-- * In-person gigs: the client picks a kelurahan (or GPS snap, never stored)
--   and a search radius; the stored point is the kelurahan centre. The exact
--   address is optional private text, released to the worker who accepts (M11,
--   OQ-2). No geocoding provider yet (PRD-10).
-- * In M9 only the client (and moderators) can see a gig; invited workers get
--   access in M11. A public gig board is P1 (GIG-09).
-- * Manual matching only until M16 (matching_mode stays 'manual').
-- * No attachments yet. At most 10 open gigs per client, 60 gig changes per
--   hour, budgets Rp1.000–Rp100.000.000 (app_config).
-- * OQ-16: optional strict budget (needs a maximum). OQ-17: key fields lock
--   while invitations are active (the check exists; invitations arrive in M11).
-- * OQ-12: an open gig expires at its date/deadline, or 30 days after
--   publishing when undated. Until the expiry job (M16) flips the status, every
--   RPC treats such a gig as expired (lazy expiry, ADR-5).
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE / CLIENT_NOT_ENABLED,
--   QJ403 EMAIL_NOT_CONFIRMED,
--   QJ409 GIG_CLOSED / GIG_EXPIRED / GIG_LOCKED / INVALID_TRANSITION,
--   QJ429 RATE_LIMITED, P0002 GIG_NOT_FOUND,
--   22023 GIG_LIMIT_REACHED / INVALID_TITLE / INVALID_DESCRIPTION /
--         INVALID_DELIVERABLES / INVALID_BUDGET / INVALID_SCHEDULE /
--         SCHEDULE_IN_PAST / INVALID_SKILLS / CATEGORY_NOT_AVAILABLE /
--         INVALID_LOCATION / INVALID_ADDRESS / PHYSICAL_REQUIRES_LOCATION /
--         INVALID_CANCEL_REASON / INVALID_ARGUMENT / SCHEDULE_TOO_FAR /
--         GIG_DRAFT_LIMIT_REACHED

create type public.gig_delivery_mode as enum ('physical', 'remote');
create type public.gig_budget_type as enum ('fixed', 'range', 'negotiable');
create type public.gig_schedule_type as enum ('at', 'window', 'deadline', 'flexible');
create type public.gig_matching_mode as enum ('manual', 'auto');
create type public.gig_status as enum ('draft', 'open', 'filled', 'cancelled', 'expired');

insert into public.app_config (key, value, description) values
  ('gig_max_open_per_client', '10',
   'Maximum open gig requests per client (M9).'),
  ('gig_writes_per_hour', '60',
   'Gig creates, edits, status changes and draft deletions per client per hour (M9, anti-spam).'),
  ('gig_budget_min_idr', '1000',
   'Lowest gig budget in whole rupiah (M9).'),
  ('gig_budget_max_idr', '100000000',
   'Highest gig budget in whole rupiah (M9).'),
  ('gig_max_drafts_per_client', '20',
   'Maximum draft gig requests per client (M9, security review).'),
  ('gig_max_schedule_days', '365',
   'How far ahead a gig''s date or deadline may be, in days (M9, security review: keeps lazy expiry meaningful).');

create table public.gig_requests (
  id uuid primary key default gen_random_uuid(),
  client_profile_id uuid not null references public.profiles (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete restrict,
  -- Same text rules as listings: no control, zero-width or direction characters.
  title text not null
    check (title = btrim(title) and char_length(title) between 5 and 100
           and title !~ '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]'),
  description text not null
    check (description = btrim(description) and char_length(description) between 20 and 4000
           and description !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]'),
  deliverables text
    check (deliverables is null
           or (deliverables = btrim(deliverables) and char_length(deliverables) between 1 and 2000
               and deliverables !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]')),
  delivery_mode public.gig_delivery_mode not null,
  budget_type public.gig_budget_type not null,
  budget_min_idr bigint check (budget_min_idr is null or budget_min_idr > 0),
  budget_max_idr bigint check (budget_max_idr is null or budget_max_idr > 0),
  budget_is_strict boolean not null default false,
  currency text not null default 'IDR' check (currency = 'IDR'),
  schedule_type public.gig_schedule_type not null,
  starts_at timestamptz,
  ends_at timestamptz,
  deadline_at timestamptz,
  matching_mode public.gig_matching_mode not null default 'manual'
    check (matching_mode = 'manual'),  -- 'auto' from M16
  status public.gig_status not null default 'draft',
  -- Moderation (MOD-04); no write path until M18.
  is_hidden boolean not null default false,
  -- Approximate public area (kecamatan) of an in-person gig, for invitations (M11).
  area_label text,
  cancel_reason text
    check (cancel_reason in ('no_longer_needed', 'found_someone', 'changed_plans', 'other')),
  published_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Budget shape: fixed → one amount (min = max); range → min < max;
  -- negotiable → none. Strict budget needs a maximum.
  check (case budget_type
           when 'fixed' then budget_min_idr is not null and budget_min_idr = budget_max_idr
           when 'range' then budget_min_idr is not null and budget_max_idr is not null
                             and budget_min_idr < budget_max_idr
           else budget_min_idr is null and budget_max_idr is null end),
  check (not budget_is_strict or budget_type <> 'negotiable'),
  -- Schedule shape.
  check (case schedule_type
           when 'at' then starts_at is not null and ends_at is null and deadline_at is null
           when 'window' then starts_at is not null and ends_at is not null and deadline_at is null
                              and ends_at > starts_at
           when 'deadline' then starts_at is null and ends_at is null and deadline_at is not null
           else starts_at is null and ends_at is null and deadline_at is null end),
  check (status = 'draft' or published_at is not null),
  -- Cancelled and expired gigs record when they closed; draft and open never do.
  check (status not in ('cancelled', 'expired') or closed_at is not null),
  check (status not in ('draft', 'open') or closed_at is null),
  check (cancel_reason is null or status = 'cancelled'),
  check (delivery_mode = 'physical' or area_label is null)
);

create index gig_requests_client_status_idx on public.gig_requests (client_profile_id, status);
create index gig_requests_status_category_idx on public.gig_requests (status, category_id) where not is_hidden;

create table public.gig_request_skills (
  gig_id uuid not null references public.gig_requests (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete restrict,
  primary key (gig_id, skill_id)
);

create index gig_request_skills_skill_idx on public.gig_request_skills (skill_id);

-- PRIVATE: where an in-person gig happens.
create table public.gig_locations (
  gig_id uuid primary key references public.gig_requests (id) on delete cascade,
  service_area_id uuid not null references public.service_areas (id) on delete restrict,
  -- Always the chosen area's centre (copied), used by matching in M10.
  task_point extensions.geography(Point, 4326) not null,
  search_radius_m integer not null check (search_radius_m in (5000, 10000, 25000, 50000)),
  -- The exact address as the client typed it. Owner only; released to the
  -- worker who accepts (M11, OQ-2).
  address_text text
    check (address_text is null
           or (address_text = btrim(address_text) and char_length(address_text) between 1 and 300
               and address_text !~ '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.gig_locations is
  'PRIVATE. Owner-readable (without coordinates). Matching reads it through definer functions only.';

create index gig_locations_task_point_idx on public.gig_locations using gist (task_point);

create trigger set_updated_at
  before update on public.gig_requests
  for each row execute function private.set_updated_at();
create trigger set_updated_at
  before update on public.gig_locations
  for each row execute function private.set_updated_at();

alter table public.gig_requests enable row level security;
alter table public.gig_request_skills enable row level security;
alter table public.gig_locations enable row level security;

-- Signed-in only; rows are further limited by the policies below. No anon access.
grant select (
  id, client_profile_id, category_id, title, description, deliverables, delivery_mode,
  budget_type, budget_min_idr, budget_max_idr, budget_is_strict, currency,
  schedule_type, starts_at, ends_at, deadline_at, matching_mode, status, is_hidden,
  area_label, cancel_reason, published_at, closed_at, created_at, updated_at
) on public.gig_requests to authenticated;
grant select (gig_id, skill_id) on public.gig_request_skills to authenticated;
-- Never the point.
grant select (gig_id, service_area_id, search_radius_m, address_text, updated_at)
  on public.gig_locations to authenticated;

create policy gig_requests_select_own
  on public.gig_requests for select to authenticated
  using (client_profile_id = (select private.current_profile_id()));

create policy gig_requests_select_moderator
  on public.gig_requests for select to authenticated
  using ((select private.is_moderator()));

-- Skills follow their gig (gig RLS), for usable skills only.
create policy gig_request_skills_select_visible
  on public.gig_request_skills for select to authenticated
  using (
    exists (select 1 from public.gig_requests g where g.id = gig_request_skills.gig_id)
    and exists (select 1 from public.skills s where s.id = gig_request_skills.skill_id)
  );

-- The location (address included) is the owner's only; moderators get access
-- through audited tools later (M18), not through this table.
create policy gig_locations_select_own
  on public.gig_locations for select to authenticated
  using (
    exists (
      select 1 from public.gig_requests g
      where g.id = gig_locations.gig_id
        and g.client_profile_id = (select private.current_profile_id())
    )
  );

-- ---------------------------------------------------------------------------
-- Helpers (not callable through the API)
-- ---------------------------------------------------------------------------

-- Lazy expiry (OQ-12, ADR-5): an open gig past its date or deadline, or undated
-- and published more than undated_gig_expiry_days ago, counts as expired.
create function private.gig_is_expired(p_gig public.gig_requests)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_gig.status = 'open' and case p_gig.schedule_type
    when 'at' then p_gig.starts_at <= now()
    when 'window' then p_gig.ends_at <= now()
    when 'deadline' then p_gig.deadline_at <= now()
    else p_gig.published_at
           + make_interval(days => private.config_int('undated_gig_expiry_days')::integer) <= now()
  end;
$$;

revoke all on function private.gig_is_expired(public.gig_requests) from public, anon, authenticated;

-- OQ-17: while a gig has active invitations, only its text may change.
-- Invitations arrive in M11, which replaces this body.
create function private.gig_has_active_invitations(p_gig_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select false;
$$;

revoke all on function private.gig_has_active_invitations(uuid) from public, anon, authenticated;

-- The caller's active, client-enabled profile, locked.
create function private.lock_my_client_profile()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
begin
  if not v_profile.is_client_enabled then
    raise exception 'CLIENT_NOT_ENABLED' using errcode = '42501';
  end if;
  return v_profile;
end;
$$;

revoke all on function private.lock_my_client_profile() from public, anon, authenticated;

create function private.check_gig_write_rate(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_rate_limit(
    'gig_write', p_profile_id::text,
    private.config_int('gig_writes_per_hour')::integer, interval '1 hour'
  );
end;
$$;

revoke all on function private.check_gig_write_rate(uuid) from public, anon, authenticated;

-- Content rules that hold for drafts too (dates may still be in the past).
create function private.assert_gig_content(
  p_category_id uuid,
  p_title text,
  p_description text,
  p_deliverables text,
  p_budget_type public.gig_budget_type,
  p_budget_min_idr bigint,
  p_budget_max_idr bigint,
  p_budget_is_strict boolean,
  p_schedule_type public.gig_schedule_type,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_deadline_at timestamptz,
  p_skill_ids uuid[]
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_min bigint := private.config_int('gig_budget_min_idr');
  v_max bigint := private.config_int('gig_budget_max_idr');
  v_skills integer;
begin
  if p_title is null or char_length(btrim(p_title)) not between 5 and 100
     or p_title ~ '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]' then
    raise exception 'INVALID_TITLE' using errcode = '22023';
  end if;
  if p_description is null or char_length(btrim(p_description)) not between 20 and 4000
     or p_description ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]' then
    raise exception 'INVALID_DESCRIPTION' using errcode = '22023';
  end if;
  if p_deliverables is not null and (char_length(btrim(p_deliverables)) not between 1 and 2000
     or p_deliverables ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]') then
    raise exception 'INVALID_DELIVERABLES' using errcode = '22023';
  end if;

  if p_budget_type is null or p_budget_is_strict is null
     or (p_budget_is_strict and p_budget_type = 'negotiable') then
    raise exception 'INVALID_BUDGET' using errcode = '22023';
  end if;
  if p_budget_type = 'negotiable' then
    if p_budget_min_idr is not null or p_budget_max_idr is not null then
      raise exception 'INVALID_BUDGET' using errcode = '22023';
    end if;
  elsif p_budget_min_idr is null or p_budget_max_idr is null
     or p_budget_min_idr < v_min or p_budget_max_idr > v_max
     or (p_budget_type = 'fixed' and p_budget_min_idr <> p_budget_max_idr)
     or (p_budget_type = 'range' and p_budget_min_idr >= p_budget_max_idr) then
    raise exception 'INVALID_BUDGET' using errcode = '22023';
  end if;

  -- (Parenthesised so PL/pgSQL does not take the CASE's THEN for the IF's.)
  if p_schedule_type is null or not (case p_schedule_type
       when 'at' then p_starts_at is not null and p_ends_at is null and p_deadline_at is null
       when 'window' then p_starts_at is not null and p_ends_at is not null and p_deadline_at is null
                          and p_ends_at > p_starts_at
       when 'deadline' then p_starts_at is null and p_ends_at is null and p_deadline_at is not null
       else p_starts_at is null and p_ends_at is null and p_deadline_at is null end) then
    raise exception 'INVALID_SCHEDULE' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.categories c
    where c.id = p_category_id and c.is_active and c.policy_status = 'allowed'
  ) then
    raise exception 'CATEGORY_NOT_AVAILABLE' using errcode = '22023';
  end if;

  if p_skill_ids is null or cardinality(p_skill_ids) > 50 then
    raise exception 'INVALID_SKILLS' using errcode = '22023';
  end if;
  -- 1–5 distinct usable skills, all in the gig's category.
  select count(distinct s.id) into v_skills
  from public.skills s
  where s.id = any (p_skill_ids)
    and s.category_id = p_category_id
    and s.is_active and s.policy_status = 'allowed';
  if v_skills not between 1 and 5
     or v_skills <> (select count(distinct x) from unnest(p_skill_ids) as x where x is not null) then
    raise exception 'INVALID_SKILLS' using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.assert_gig_content(
  uuid, text, text, text, public.gig_budget_type, bigint, bigint, boolean,
  public.gig_schedule_type, timestamptz, timestamptz, timestamptz, uuid[]
) from public, anon, authenticated;

-- Everything that must hold for a gig to be open.
-- p_publishing: true when opening a draft (the task must still lie ahead);
-- false when editing an open gig (it only must not be over: a started window
-- can still be edited until it ends).
create function private.assert_gig_publishable(
  p_gig public.gig_requests,
  p_profile public.profiles,
  p_publishing boolean default true
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not p_profile.is_client_enabled then
    raise exception 'CLIENT_NOT_ENABLED' using errcode = '42501';
  end if;
  if p_profile.contact_verified_at is null then
    raise exception 'EMAIL_NOT_CONFIRMED' using errcode = 'QJ403';
  end if;
  perform private.assert_gig_content(
    p_gig.category_id, p_gig.title, p_gig.description, p_gig.deliverables,
    p_gig.budget_type, p_gig.budget_min_idr, p_gig.budget_max_idr, p_gig.budget_is_strict,
    p_gig.schedule_type, p_gig.starts_at, p_gig.ends_at, p_gig.deadline_at,
    array(select gs.skill_id from public.gig_request_skills gs where gs.gig_id = p_gig.id)
  );
  if p_publishing and coalesce(p_gig.deadline_at, p_gig.starts_at) <= now() then
    raise exception 'SCHEDULE_IN_PAST' using errcode = '22023';
  end if;
  if not p_publishing and coalesce(p_gig.deadline_at, p_gig.ends_at, p_gig.starts_at) <= now() then
    raise exception 'SCHEDULE_IN_PAST' using errcode = '22023';
  end if;
  -- Far-future dates would never expire (OQ-12) and hold an open slot.
  if coalesce(p_gig.deadline_at, p_gig.ends_at, p_gig.starts_at)
     > now() + make_interval(days => private.config_int('gig_max_schedule_days')::integer) then
    raise exception 'SCHEDULE_TOO_FAR' using errcode = '22023';
  end if;
  if p_gig.delivery_mode = 'physical' and not exists (
    select 1 from public.gig_locations l
    join public.service_areas a on a.id = l.service_area_id and a.is_active
    where l.gig_id = p_gig.id
  ) then
    raise exception 'PHYSICAL_REQUIRES_LOCATION' using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.assert_gig_publishable(public.gig_requests, public.profiles, boolean)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Creates (p_gig_id null) or updates a gig. New gigs are drafts. An open gig
-- must stay publishable; while it has active invitations (M11) only the title,
-- description and deliverables may change (OQ-17). For an in-person gig the
-- location is optional in a draft; p_area_id null removes it.
create function public.save_gig(
  p_gig_id uuid,
  p_category_id uuid,
  p_title text,
  p_description text,
  p_deliverables text,
  p_delivery_mode public.gig_delivery_mode,
  p_budget_type public.gig_budget_type,
  p_budget_min_idr bigint,
  p_budget_max_idr bigint,
  p_budget_is_strict boolean,
  p_schedule_type public.gig_schedule_type,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_deadline_at timestamptz,
  p_area_id uuid,
  p_search_radius_m integer,
  p_address_text text,
  p_skill_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_client_profile();
  v_gig public.gig_requests;
  v_id uuid;
  v_deliverables text := nullif(btrim(p_deliverables), '');
  v_address text := nullif(btrim(p_address_text), '');
  v_area public.service_areas;
  v_old_location public.gig_locations;
begin
  if p_delivery_mode is null then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  perform private.check_gig_write_rate(v_profile.id);
  perform private.assert_gig_content(
    p_category_id, p_title, p_description, v_deliverables,
    p_budget_type, p_budget_min_idr, p_budget_max_idr, coalesce(p_budget_is_strict, false),
    p_schedule_type, p_starts_at, p_ends_at, p_deadline_at, p_skill_ids
  );

  -- Location rules: remote gigs have none; an in-person area must be an
  -- active service area with an allowed radius.
  if p_delivery_mode = 'remote' then
    if p_area_id is not null or p_search_radius_m is not null or v_address is not null then
      raise exception 'INVALID_LOCATION' using errcode = '22023';
    end if;
  elsif p_area_id is not null then
    select * into v_area from public.service_areas a where a.id = p_area_id and a.is_active;
    if v_area.id is null or p_search_radius_m is null
       or p_search_radius_m not in (5000, 10000, 25000, 50000) then
      raise exception 'INVALID_LOCATION' using errcode = '22023';
    end if;
  elsif p_search_radius_m is not null or v_address is not null then
    raise exception 'INVALID_LOCATION' using errcode = '22023';
  end if;
  if v_address is not null and (char_length(v_address) > 300
     or v_address ~ '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]') then
    raise exception 'INVALID_ADDRESS' using errcode = '22023';
  end if;

  if p_gig_id is null then
    if (select count(*) from public.gig_requests g
        where g.client_profile_id = v_profile.id and g.status = 'draft')
       >= private.config_int('gig_max_drafts_per_client') then
      raise exception 'GIG_DRAFT_LIMIT_REACHED' using errcode = '22023';
    end if;
    insert into public.gig_requests (
      client_profile_id, category_id, title, description, deliverables, delivery_mode,
      budget_type, budget_min_idr, budget_max_idr, budget_is_strict,
      schedule_type, starts_at, ends_at, deadline_at, area_label
    ) values (
      v_profile.id, p_category_id, btrim(p_title), btrim(p_description), v_deliverables, p_delivery_mode,
      p_budget_type, p_budget_min_idr, p_budget_max_idr, coalesce(p_budget_is_strict, false),
      p_schedule_type, p_starts_at, p_ends_at, p_deadline_at, v_area.district
    )
    returning id into v_id;
  else
    select * into v_gig from public.gig_requests g
    where g.id = p_gig_id and g.client_profile_id = v_profile.id
    for update;
    if v_gig.id is null then
      raise exception 'GIG_NOT_FOUND' using errcode = 'P0002';
    end if;
    if v_gig.status not in ('draft', 'open') then
      raise exception 'GIG_CLOSED' using errcode = 'QJ409';
    end if;
    if private.gig_is_expired(v_gig) then
      raise exception 'GIG_EXPIRED' using errcode = 'QJ409';
    end if;
    if private.gig_has_active_invitations(v_gig.id) then
      select * into v_old_location from public.gig_locations l where l.gig_id = v_gig.id;
      if v_gig.category_id is distinct from p_category_id
         or v_gig.delivery_mode is distinct from p_delivery_mode
         or v_gig.budget_type is distinct from p_budget_type
         or v_gig.budget_min_idr is distinct from p_budget_min_idr
         or v_gig.budget_max_idr is distinct from p_budget_max_idr
         or v_gig.budget_is_strict is distinct from coalesce(p_budget_is_strict, false)
         or v_gig.schedule_type is distinct from p_schedule_type
         or v_gig.starts_at is distinct from p_starts_at
         or v_gig.ends_at is distinct from p_ends_at
         or v_gig.deadline_at is distinct from p_deadline_at
         or v_old_location.service_area_id is distinct from p_area_id
         or v_old_location.search_radius_m is distinct from p_search_radius_m
         or v_old_location.address_text is distinct from v_address
         or array(select gs.skill_id from public.gig_request_skills gs where gs.gig_id = v_gig.id order by 1)
            is distinct from array(select distinct x from unnest(p_skill_ids) as x where x is not null order by 1) then
        raise exception 'GIG_LOCKED' using errcode = 'QJ409';
      end if;
    end if;
    update public.gig_requests set
      category_id = p_category_id,
      title = btrim(p_title),
      description = btrim(p_description),
      deliverables = v_deliverables,
      delivery_mode = p_delivery_mode,
      budget_type = p_budget_type,
      budget_min_idr = p_budget_min_idr,
      budget_max_idr = p_budget_max_idr,
      budget_is_strict = coalesce(p_budget_is_strict, false),
      schedule_type = p_schedule_type,
      starts_at = p_starts_at,
      ends_at = p_ends_at,
      deadline_at = p_deadline_at,
      area_label = v_area.district
    where id = p_gig_id;
    v_id := p_gig_id;
  end if;

  if v_area.id is null then
    delete from public.gig_locations where gig_id = v_id;
  else
    insert into public.gig_locations (gig_id, service_area_id, task_point, search_radius_m, address_text)
    values (v_id, v_area.id, v_area.centre, p_search_radius_m, v_address)
    on conflict (gig_id) do update set
      service_area_id = excluded.service_area_id,
      task_point = excluded.task_point,
      search_radius_m = excluded.search_radius_m,
      address_text = excluded.address_text;
  end if;

  delete from public.gig_request_skills where gig_id = v_id;
  insert into public.gig_request_skills (gig_id, skill_id)
  select distinct v_id, x from unnest(p_skill_ids) as x where x is not null;

  -- An open gig must remain publishable after the edit.
  select * into v_gig from public.gig_requests where id = v_id;
  if v_gig.status = 'open' then
    perform private.assert_gig_publishable(v_gig, v_profile, false);
  end if;

  return v_id;
end;
$$;

revoke all on function public.save_gig(
  uuid, uuid, text, text, text, public.gig_delivery_mode, public.gig_budget_type,
  bigint, bigint, boolean, public.gig_schedule_type, timestamptz, timestamptz, timestamptz,
  uuid, integer, text, uuid[]
) from public, anon, authenticated;
grant execute on function public.save_gig(
  uuid, uuid, text, text, text, public.gig_delivery_mode, public.gig_budget_type,
  bigint, bigint, boolean, public.gig_schedule_type, timestamptz, timestamptz, timestamptz,
  uuid, integer, text, uuid[]
) to authenticated;

-- draft → open (publish), open → cancelled (with an optional reason). An open
-- gig that is already past its date can still be cancelled, not edited.
create function public.set_gig_status(
  p_gig_id uuid,
  p_status public.gig_status,
  p_cancel_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_client_profile();
  v_gig public.gig_requests;
begin
  perform private.check_gig_write_rate(v_profile.id);
  select * into v_gig from public.gig_requests g
  where g.id = p_gig_id and g.client_profile_id = v_profile.id
  for update;
  if v_gig.id is null then
    raise exception 'GIG_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_gig.status = 'draft' and p_status = 'open' then
    if p_cancel_reason is not null then
      raise exception 'INVALID_ARGUMENT' using errcode = '22023';
    end if;
    perform private.assert_gig_publishable(v_gig, v_profile);
    if (select count(*) from public.gig_requests g
        where g.client_profile_id = v_profile.id and g.status = 'open'
          and not private.gig_is_expired(g))
       >= private.config_int('gig_max_open_per_client') then
      raise exception 'GIG_LIMIT_REACHED' using errcode = '22023';
    end if;
    update public.gig_requests set status = 'open', published_at = now() where id = p_gig_id;
  elsif v_gig.status = 'open' and p_status = 'cancelled' then
    if p_cancel_reason is not null
       and p_cancel_reason not in ('no_longer_needed', 'found_someone', 'changed_plans', 'other') then
      raise exception 'INVALID_CANCEL_REASON' using errcode = '22023';
    end if;
    -- Closing pending invitations and stopping match runs join here in M11/M16.
    -- A lazily expired open gig becomes 'cancelled' here (the client's explicit
    -- action wins); the M16 expiry job only touches gigs still 'open'.
    update public.gig_requests set
      status = 'cancelled', cancel_reason = p_cancel_reason, closed_at = now()
    where id = p_gig_id;
  else
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;
end;
$$;

revoke all on function public.set_gig_status(uuid, public.gig_status, text) from public, anon, authenticated;
grant execute on function public.set_gig_status(uuid, public.gig_status, text) to authenticated;

create function public.delete_gig_draft(p_gig_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_client_profile();
  v_gig public.gig_requests;
begin
  perform private.check_gig_write_rate(v_profile.id);
  select * into v_gig from public.gig_requests g
  where g.id = p_gig_id and g.client_profile_id = v_profile.id
  for update;
  if v_gig.id is null then
    raise exception 'GIG_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_gig.status <> 'draft' then
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;
  delete from public.gig_requests where id = p_gig_id;
end;
$$;

revoke all on function public.delete_gig_draft(uuid) from public, anon, authenticated;
grant execute on function public.delete_gig_draft(uuid) to authenticated;

-- The caller's gigs with their effective status (lazy expiry applied), for
-- lists and detail pages. Owner only.
create function public.get_my_gigs(p_gig_id uuid default null)
returns table (
  id uuid,
  title text,
  delivery_mode public.gig_delivery_mode,
  budget_type public.gig_budget_type,
  budget_min_idr bigint,
  budget_max_idr bigint,
  schedule_type public.gig_schedule_type,
  starts_at timestamptz,
  ends_at timestamptz,
  deadline_at timestamptz,
  status public.gig_status,
  effective_status public.gig_status,
  area_label text,
  published_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  return query
  select g.id, g.title, g.delivery_mode, g.budget_type, g.budget_min_idr, g.budget_max_idr,
         g.schedule_type, g.starts_at, g.ends_at, g.deadline_at, g.status,
         case when private.gig_is_expired(g) then 'expired'::public.gig_status else g.status end,
         g.area_label, g.published_at, g.updated_at
  from public.gig_requests g
  where g.client_profile_id = v_me
    and (p_gig_id is null or g.id = p_gig_id)
  order by g.updated_at desc, g.id;
end;
$$;

revoke all on function public.get_my_gigs(uuid) from public, anon, authenticated;
grant execute on function public.get_my_gigs(uuid) to authenticated;
