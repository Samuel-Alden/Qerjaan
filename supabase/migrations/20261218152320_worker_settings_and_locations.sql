-- M5 (SK-07, MAT-06/07/08): worker settings and private service location.
--
-- Location privacy (SECURITY_AND_PRIVACY §6, product owner decisions
-- 2026-12-18):
-- * Workers pick a neighbourhood (kelurahan) from `service_areas`. The stored
--   point is always that neighbourhood's centre, never the user's position.
-- * An optional GPS button only finds the nearest neighbourhood; the raw
--   coordinates are neither stored nor logged.
-- * Publicly, only the district (kecamatan) is shown, via profiles.area_label.
-- * No API role can read any coordinate column.
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE / WORKER_NOT_ENABLED,
--              22023 NO_WORK_MODE / LOCATION_REQUIRED / INVALID_RADIUS /
--                    AREA_NOT_AVAILABLE / INVALID_COORDINATES

create table public.service_areas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  city text not null check (char_length(btrim(city)) between 1 and 80),
  district text not null check (char_length(btrim(district)) between 1 and 80),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  centre extensions.geography(Point, 4326) not null,
  sort_order smallint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

comment on table public.service_areas is
  'Neighbourhoods (kelurahan) workers can choose as their service area. Centre points from OpenStreetMap (ODbL).';

create index service_areas_centre_idx on public.service_areas using gist (centre);

create table public.worker_settings (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  is_available boolean not null default true,
  accepts_physical boolean not null default false,
  accepts_remote boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A worker who is taking work must accept at least one kind of work.
  check (not is_available or accepts_physical or accepts_remote)
);

create table public.worker_locations (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  service_area_id uuid not null references public.service_areas (id) on delete restrict,
  -- Always the chosen area's centre (copied), used by matching in M10.
  service_point extensions.geography(Point, 4326) not null,
  travel_radius_m integer not null check (travel_radius_m in (5000, 10000, 25000, 50000)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.worker_locations is
  'PRIVATE. Owner-readable (without coordinates). Matching reads it through definer functions only.';

create index worker_locations_service_point_idx
  on public.worker_locations using gist (service_point);
create index worker_locations_service_area_id_idx
  on public.worker_locations (service_area_id);

create trigger set_updated_at
  before update on public.worker_settings
  for each row execute function private.set_updated_at();
create trigger set_updated_at
  before update on public.worker_locations
  for each row execute function private.set_updated_at();

alter table public.service_areas enable row level security;
alter table public.worker_settings enable row level security;
alter table public.worker_locations enable row level security;

-- Area names are public; their coordinates are not granted to anyone.
grant select (id, slug, city, district, name, sort_order)
  on public.service_areas to anon, authenticated;
create policy service_areas_select_active
  on public.service_areas for select to anon, authenticated
  using (is_active);

-- Settings are public for active, worker-enabled profiles (chained through
-- the RLS of profiles), and always visible to the owner.
grant select (profile_id, is_available, accepts_physical, accepts_remote)
  on public.worker_settings to anon, authenticated;
create policy worker_settings_select_public
  on public.worker_settings for select to anon, authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = worker_settings.profile_id and p.is_worker_enabled
    )
  );
create policy worker_settings_select_own
  on public.worker_settings for select to authenticated
  using (profile_id = (select private.current_profile_id()));

-- Locations: owner only, and never the point itself.
grant select (profile_id, service_area_id, travel_radius_m)
  on public.worker_locations to authenticated;
create policy worker_locations_select_own
  on public.worker_locations for select to authenticated
  using (profile_id = (select private.current_profile_id()));

-- The caller's active, worker-enabled profile id, locked for the update.
create function private.lock_my_worker_profile()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_is_worker boolean;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  select p.id, p.is_worker_enabled into v_profile_id, v_is_worker
  from public.profiles p
  where p.owner_user_id = auth.uid() and p.status = 'active'
  for update;
  if v_profile_id is null then
    raise exception 'PROFILE_NOT_ACTIVE' using errcode = '42501';
  end if;
  if not v_is_worker then
    raise exception 'WORKER_NOT_ENABLED' using errcode = '42501';
  end if;
  return v_profile_id;
end;
$$;

revoke all on function private.lock_my_worker_profile() from public, anon, authenticated;

create function public.set_my_worker_settings(
  p_is_available boolean,
  p_accepts_physical boolean,
  p_accepts_remote boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := private.lock_my_worker_profile();
  v_available boolean := coalesce(p_is_available, false);
  v_physical boolean := coalesce(p_accepts_physical, false);
  v_remote boolean := coalesce(p_accepts_remote, false);
begin
  if v_available and not (v_physical or v_remote) then
    raise exception 'NO_WORK_MODE' using errcode = '22023';
  end if;
  if v_physical and not exists (
    select 1 from public.worker_locations l where l.profile_id = v_profile_id
  ) then
    raise exception 'LOCATION_REQUIRED' using errcode = '22023';
  end if;

  insert into public.worker_settings (profile_id, is_available, accepts_physical, accepts_remote)
  values (v_profile_id, v_available, v_physical, v_remote)
  on conflict (profile_id) do update
    set is_available = excluded.is_available,
        accepts_physical = excluded.accepts_physical,
        accepts_remote = excluded.accepts_remote;
end;
$$;

revoke all on function public.set_my_worker_settings(boolean, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.set_my_worker_settings(boolean, boolean, boolean)
  to authenticated;

-- Sets the caller's service area and travel radius. The point stored is the
-- area's centre; the public area label becomes the district only.
create function public.set_my_service_area(p_area_id uuid, p_travel_radius_m integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := private.lock_my_worker_profile();
  v_centre extensions.geography;
  v_district text;
begin
  if p_travel_radius_m is null or p_travel_radius_m not in (5000, 10000, 25000, 50000) then
    raise exception 'INVALID_RADIUS' using errcode = '22023';
  end if;

  select a.centre, a.district into v_centre, v_district
  from public.service_areas a
  where a.id = p_area_id and a.is_active;
  if v_centre is null then
    raise exception 'AREA_NOT_AVAILABLE' using errcode = '22023';
  end if;

  insert into public.worker_locations (profile_id, service_area_id, service_point, travel_radius_m)
  values (v_profile_id, p_area_id, v_centre, p_travel_radius_m)
  on conflict (profile_id) do update
    set service_area_id = excluded.service_area_id,
        service_point = excluded.service_point,
        travel_radius_m = excluded.travel_radius_m;

  update public.profiles set area_label = v_district where id = v_profile_id;
end;
$$;

revoke all on function public.set_my_service_area(uuid, integer) from public, anon, authenticated;
grant execute on function public.set_my_service_area(uuid, integer) to authenticated;

-- Deletes the caller's location (PRD §8): in-person work is switched off, and
-- if that leaves no kind of work, the worker stops taking work.
create function public.delete_my_location()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  -- Allowed for any own profile (also suspended or non-worker): removing
  -- personal data must always be possible.
  select p.id into v_profile_id
  from public.profiles p
  where p.owner_user_id = auth.uid()
  for update;
  if v_profile_id is null then
    raise exception 'PROFILE_NOT_ACTIVE' using errcode = '42501';
  end if;

  delete from public.worker_locations where profile_id = v_profile_id;
  update public.worker_settings
    set accepts_physical = false,
        is_available = is_available and accepts_remote
    where profile_id = v_profile_id;
  update public.profiles set area_label = null where id = v_profile_id;
end;
$$;

revoke all on function public.delete_my_location() from public, anon, authenticated;
grant execute on function public.delete_my_location() to authenticated;

-- For the optional "use my location" button: returns the nearest active area
-- within 15 km of the given position, or no row. Stores and logs nothing;
-- callers must not log the coordinates either. The browser already rounds the
-- position to 2 decimals (about 1 km); it is rounded again here.
-- Only active, worker-enabled profiles may call it.
create function public.find_nearest_service_area(p_lat double precision, p_lng double precision)
returns table (id uuid, district text, name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_lat double precision := round(p_lat::numeric, 2)::double precision;
  v_lng double precision := round(p_lng::numeric, 2)::double precision;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.owner_user_id = auth.uid() and p.status = 'active' and p.is_worker_enabled
  ) then
    raise exception 'WORKER_NOT_ENABLED' using errcode = '42501';
  end if;
  -- NaN compares greater than every number in Postgres, so it fails BETWEEN;
  -- the explicit check documents it.
  if v_lat is null or v_lng is null or v_lat = 'NaN' or v_lng = 'NaN'
     or v_lat not between -90 and 90 or v_lng not between -180 and 180 then
    raise exception 'INVALID_COORDINATES' using errcode = '22023';
  end if;

  return query
  with here as (
    select extensions.st_setsrid(extensions.st_makepoint(v_lng, v_lat), 4326)::extensions.geography as g
  )
  select a.id, a.district, a.name
  from public.service_areas a, here
  where a.is_active
    and extensions.st_dwithin(a.centre, here.g, 15000)
  order by extensions.st_distance(a.centre, here.g)
  limit 1;
end;
$$;

revoke all on function public.find_nearest_service_area(double precision, double precision)
  from public, anon, authenticated;
grant execute on function public.find_nearest_service_area(double precision, double precision)
  to authenticated;

-- When a profile stops offering services, its service location is deleted and
-- the public district cleared (no stale private data or public area).
create function private.clear_location_when_worker_disabled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_worker_enabled and not new.is_worker_enabled then
    delete from public.worker_locations where profile_id = new.id;
    update public.worker_settings set accepts_physical = false,
           is_available = is_available and accepts_remote
      where profile_id = new.id;
    new.area_label := null;
  end if;
  return new;
end;
$$;

revoke all on function private.clear_location_when_worker_disabled()
  from public, anon, authenticated;

create trigger clear_location_when_worker_disabled
  before update of is_worker_enabled on public.profiles
  for each row execute function private.clear_location_when_worker_disabled();
