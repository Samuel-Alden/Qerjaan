-- M10 (GIG-03, MAT-01…05, MAT-09, SK-07): worker unavailability and the
-- eligibility search behind manual discovery.
--
-- Product owner decisions (2026-12-19):
-- * Scoring v1 weights 40/20/15/15/10 (PRD §7.2) are applied in TypeScript
--   (modules/matching/domain/score.ts); this file only filters and returns
--   raw features.
-- * Workers can add private "unavailable" date ranges. A gig whose whole
--   period lies inside one excludes the worker; flexible gigs are unaffected.
-- * Budget uses the worker's cheapest matching listing with a fixed or
--   starting price (OQ-16: only comparable prices exclude under strict budget).
-- * At most 200 eligible workers are returned per search; the app shows the
--   best 50.
-- * Hard filters: OQ-1 (both radii), OQ-15 (at least one skill), blocks,
--   suspension, availability, work type, self.
--
-- Privacy: the search returns a distance band, never metres or coordinates,
-- and only to the gig's owner, for an open gig, rate limited.
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE / WORKER_NOT_ENABLED,
--   QJ409 GIG_NOT_OPEN, QJ429 RATE_LIMITED, P0002 GIG_NOT_FOUND /
--   UNAVAILABILITY_NOT_FOUND,
--   22023 INVALID_DATES / DATES_IN_PAST / DATES_TOO_FAR /
--         UNAVAILABILITY_LIMIT_REACHED

insert into public.app_config (key, value, description) values
  ('match_searches_per_hour', '60',
   'Eligible-worker searches per client per hour (M10, limits location probing and scraping).'),
  ('match_max_candidates', '200',
   'Most eligible workers one search returns for ranking (M10).'),
  ('unavailability_max_per_worker', '20',
   'Most current or future unavailable ranges per worker (M10).'),
  ('unavailability_max_days_ahead', '365',
   'How far ahead an unavailable range may end, in days (M10).'),
  ('unavailability_writes_per_hour', '30',
   'Unavailable-range adds and removals per worker per hour (M10, anti-spam).');

-- PRIVATE: periods a worker is not taking work. Dates are in the worker's own
-- timezone (profiles.timezone); both ends are inclusive.
create table public.worker_unavailability (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

comment on table public.worker_unavailability is
  'PRIVATE. Owner-readable. Matching reads it through definer functions only, as a yes/no check.';

create index worker_unavailability_profile_idx on public.worker_unavailability (profile_id, ends_on);

alter table public.worker_unavailability enable row level security;

grant select (id, profile_id, starts_on, ends_on, created_at)
  on public.worker_unavailability to authenticated;
create policy worker_unavailability_select_own
  on public.worker_unavailability for select to authenticated
  using (profile_id = (select private.current_profile_id()));

create function private.check_unavailability_write_rate(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_rate_limit(
    'unavailability_write', p_profile_id::text,
    private.config_int('unavailability_writes_per_hour')::integer, interval '1 hour'
  );
end;
$$;

revoke all on function private.check_unavailability_write_rate(uuid) from public, anon, authenticated;

-- Adds an unavailable range for the caller (a worker). Returns its id.
create function public.add_my_unavailability(p_starts_on date, p_ends_on date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := private.lock_my_worker_profile();
  v_today date;
  v_id uuid;
begin
  perform private.check_unavailability_write_rate(v_profile_id);

  select (now() at time zone p.timezone)::date into v_today
  from public.profiles p where p.id = v_profile_id;

  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on then
    raise exception 'INVALID_DATES' using errcode = '22023';
  end if;
  if p_ends_on < v_today then
    raise exception 'DATES_IN_PAST' using errcode = '22023';
  end if;
  if p_ends_on > v_today + private.config_int('unavailability_max_days_ahead')::integer then
    raise exception 'DATES_TOO_FAR' using errcode = '22023';
  end if;
  if (select count(*) from public.worker_unavailability u
      where u.profile_id = v_profile_id and u.ends_on >= v_today)
     >= private.config_int('unavailability_max_per_worker') then
    raise exception 'UNAVAILABILITY_LIMIT_REACHED' using errcode = '22023';
  end if;

  -- Past days are irrelevant to matching: store from today at the earliest.
  insert into public.worker_unavailability (profile_id, starts_on, ends_on)
  values (v_profile_id, greatest(p_starts_on, v_today), p_ends_on)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.add_my_unavailability(date, date) from public, anon, authenticated;
grant execute on function public.add_my_unavailability(date, date) to authenticated;

-- Removes one of the caller's ranges. Someone else's id is "not found".
create function public.remove_my_unavailability(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
begin
  perform private.check_unavailability_write_rate(v_profile.id);
  delete from public.worker_unavailability u
  where u.id = p_id and u.profile_id = v_profile.id;
  if not found then
    raise exception 'UNAVAILABILITY_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.remove_my_unavailability(uuid) from public, anon, authenticated;
grant execute on function public.remove_my_unavailability(uuid) to authenticated;

-- Turning "offer services" off removes the worker's ranges too (same as the
-- location in M5): nothing private lingers for a non-worker.
create function private.clear_unavailability_when_not_worker()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_worker_enabled and not new.is_worker_enabled then
    delete from public.worker_unavailability u where u.profile_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function private.clear_unavailability_when_not_worker() from public, anon, authenticated;

create trigger clear_unavailability_when_not_worker
  after update of is_worker_enabled on public.profiles
  for each row execute function private.clear_unavailability_when_not_worker();

-- Eligible workers for one of the caller's open gigs, with raw ranking
-- features. No coordinates or metres: distance is a band.
--   availability: 'free'    — the gig has dates and no range covers all of them
--                 'unknown' — flexible gig (no dates)
--   A range covering the gig's whole period excludes the worker. A partial
--   overlap is deliberately not distinguished from 'free' (security review:
--   it would reveal a worker's individual days off).
create function public.search_eligible_workers(p_gig_id uuid)
returns table (
  worker_profile_id uuid,
  display_name text,
  avatar_path text,
  area_label text,
  skills_matched integer,
  skills_required integer,
  distance_band text,
  availability text,
  price_type public.listing_price_type,
  price_idr bigint,
  listing_id uuid,
  listing_title text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_gig public.gig_requests;
  v_point extensions.geography;
  v_radius integer;
  v_from timestamptz;
  v_to timestamptz;
  v_peers uuid[] := private.block_peer_ids();
  v_required integer;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  -- Read-only: no row lock on the caller's profile (security review).
  select p.id into v_profile_id from public.profiles p
  where p.owner_user_id = auth.uid() and p.status = 'active';
  if v_profile_id is null then
    raise exception 'PROFILE_NOT_ACTIVE' using errcode = '42501';
  end if;

  select g.* into v_gig from public.gig_requests g
  where g.id = p_gig_id and g.client_profile_id = v_profile_id;
  if v_gig.id is null then
    raise exception 'GIG_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_gig.status <> 'open' or v_gig.is_hidden or private.gig_is_expired(v_gig) then
    raise exception 'GIG_NOT_OPEN' using errcode = 'QJ409';
  end if;

  perform private.check_rate_limit(
    'match_search', v_profile_id::text,
    private.config_int('match_searches_per_hour')::integer, interval '1 hour'
  );

  if v_gig.delivery_mode = 'physical' then
    select gl.task_point, gl.search_radius_m into v_point, v_radius
    from public.gig_locations gl where gl.gig_id = v_gig.id;
    if v_point is null then
      return;  -- an open in-person gig always has a location; be safe
    end if;
  end if;

  -- The gig's period, for the unavailability check (null for flexible).
  v_from := case v_gig.schedule_type
    when 'at' then v_gig.starts_at
    when 'window' then v_gig.starts_at
    when 'deadline' then now()
  end;
  v_to := case v_gig.schedule_type
    when 'at' then v_gig.starts_at
    when 'window' then v_gig.ends_at
    when 'deadline' then v_gig.deadline_at
  end;

  -- Usable required skills (allowed and active, in an allowed category).
  select count(*) into v_required
  from public.gig_request_skills gs
  join public.skills s on s.id = gs.skill_id
  join public.categories c on c.id = s.category_id
  where gs.gig_id = v_gig.id and s.is_active and s.policy_status = 'allowed'
    and c.is_active and c.policy_status = 'allowed';
  if v_required = 0 then
    return;
  end if;

  return query
  with gig_skills as (
    select gs.skill_id
    from public.gig_request_skills gs
    join public.skills s on s.id = gs.skill_id
    join public.categories c on c.id = s.category_id
    where gs.gig_id = v_gig.id and s.is_active and s.policy_status = 'allowed'
      and c.is_active and c.policy_status = 'allowed'
  ),
  base as (
    select p.id, p.display_name, p.avatar_path, p.area_label, p.timezone,
           (select count(*)::integer from public.profile_skills ps
            where ps.profile_id = p.id and ps.skill_id in (select skill_id from gig_skills)) as matched
    from public.profiles p
    -- No settings row yet means the table defaults: available, remote only.
    left join public.worker_settings ws on ws.profile_id = p.id
    join public.categories c on c.id = v_gig.category_id
    where p.status = 'active' and p.is_worker_enabled and p.contact_verified_at is not null
      and coalesce(ws.is_available, true)
      and p.id <> v_profile_id
      and not (p.id = any (v_peers))
      and c.is_active and c.policy_status = 'allowed'
      and case v_gig.delivery_mode when 'physical' then coalesce(ws.accepts_physical, false)
                                   else coalesce(ws.accepts_remote, true) end
  ),
  skilled as (
    select b.* from base b where b.matched >= 1
  ),
  placed as (
    -- Both radii (OQ-1). st_dwithin pre-filters with 1 m of slack; the exact
    -- distance decides. Remote gigs: no distance (MAT-05).
    select sk.*,
      case when v_gig.delivery_mode = 'physical'
           then extensions.st_distance(wl.service_point, v_point) end as metres
    from skilled sk
    left join public.worker_locations wl on wl.profile_id = sk.id
    where v_gig.delivery_mode = 'remote'
       or (wl.service_point is not null
           and extensions.st_dwithin(wl.service_point, v_point, least(v_radius, wl.travel_radius_m) + 1)
           and extensions.st_distance(wl.service_point, v_point) <= v_radius
           and extensions.st_distance(wl.service_point, v_point) <= wl.travel_radius_m)
  ),
  timed as (
    select pl.*,
      case when v_from is null then 'unknown' else 'free' end as avail,
      (v_from is not null and exists (
        select 1 from public.worker_unavailability u
        where u.profile_id = pl.id
          and (u.starts_on::timestamp at time zone pl.timezone) <= v_from
          and ((u.ends_on + 1)::timestamp at time zone pl.timezone) > v_to
      )) as covered
    from placed pl
  ),
  priced as (
    -- The worker's matching listing: active, in the gig's category, sharing
    -- a skill, deliverable in the gig's mode. Comparable prices (fixed or
    -- starting) first, cheapest first; otherwise the newest.
    select t.*, ml.id as l_id, ml.title as l_title, ml.price_type as l_type, ml.price_idr as l_price
    from timed t
    left join lateral (
      select l.id, l.title, l.price_type, l.price_idr
      from public.service_listings l
      where l.owner_profile_id = t.id and l.status = 'active' and not l.is_hidden
        and l.category_id = v_gig.category_id
        and (case v_gig.delivery_mode when 'physical' then l.delivery_mode in ('physical', 'either')
                                      else l.delivery_mode in ('remote', 'either') end)
        and exists (select 1 from public.service_listing_skills ls
                    where ls.listing_id = l.id and ls.skill_id in (select skill_id from gig_skills))
      order by (l.price_type in ('fixed', 'starting')) desc, l.price_idr nulls last,
               l.published_at desc, l.id
      limit 1
    ) ml on true
    where not t.covered
  ),
  budgeted as (
    -- Strict budget (OQ-16): only a comparable price above the maximum excludes.
    select pr.* from priced pr
    where not (v_gig.budget_is_strict
               and pr.l_type in ('fixed', 'starting')
               and pr.l_price > v_gig.budget_max_idr)
  )
  select bu.id, bu.display_name, bu.avatar_path, bu.area_label,
         bu.matched, v_required,
         private.distance_band(bu.metres),
         bu.avail,
         bu.l_type, bu.l_price, bu.l_id, bu.l_title
  from budgeted bu
  order by bu.matched desc, bu.metres nulls first, bu.id
  limit private.config_int('match_max_candidates')::integer;
end;
$$;

revoke all on function public.search_eligible_workers(uuid) from public, anon, authenticated;
grant execute on function public.search_eligible_workers(uuid) to authenticated;
