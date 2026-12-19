-- M7 (PRD §5.7, GIG-03 part): public listing search.
--
-- Product owner decisions (2026-12-18):
-- * Anyone may browse listings, signed in or not (confirms assumption C.4).
-- * The searcher picks a kelurahan (or snaps to one by GPS); it is not stored.
-- * In-person listings appear only within BOTH the searcher's distance and the
--   worker's travel radius (OQ-1). Remote listings always appear.
-- * Distances are shown as bands only: ≤5, 5–10, 10–25, 25–50 km.
-- * "Either" listings without a worker area count as remote (M6 follow-up).
--
-- These are the first functions anon may execute (guard test 3 allowlists
-- exactly them). search_public_listings is SECURITY DEFINER because it reads
-- private worker locations; it therefore repeats every public-visibility rule
-- of service_listings explicitly and returns no coordinates or metres.
--
-- Error codes: 22023 INVALID_ARGUMENT / INVALID_CURSOR / INVALID_COORDINATES

-- Sorting and paging by "newest" rely on every active listing having been
-- published (set_listing_status always sets it).
alter table public.service_listings
  add constraint service_listings_active_has_published_at
  check (status <> 'active' or published_at is not null);

create index service_listings_active_published_idx
  on public.service_listings (published_at desc, id desc)
  where status = 'active' and not is_hidden;

-- Distance band for a distance in metres (upper bounds inclusive).
create function private.distance_band(p_metres double precision)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_metres is null then null
    when p_metres <= 5000 then 'lte5'
    when p_metres <= 10000 then '5_10'
    when p_metres <= 25000 then '10_25'
    when p_metres <= 50000 then '25_50'
    else null
  end
$$;

revoke all on function private.distance_band(double precision) from public, anon, authenticated;

create function public.search_public_listings(
  p_category_id uuid default null,
  p_skill_id uuid default null,
  p_work_mode text default null,           -- 'in_person' | 'remote' | null
  p_price_type public.listing_price_type default null,
  p_area_id uuid default null,             -- searcher's kelurahan
  p_max_distance_m integer default null,   -- 5000 | 10000 | 25000 | 50000
  p_sort text default 'newest',            -- 'newest' | 'price' | 'nearest'
  p_cursor text default null,              -- '<k1>|<k2>|<id>' from the last row
  p_limit integer default 20
)
returns table (
  id uuid,
  title text,
  category_name text,
  delivery_mode public.listing_delivery_mode,
  price_type public.listing_price_type,
  price_idr bigint,
  lead_time_text text,
  published_at timestamptz,
  owner_profile_id uuid,
  owner_display_name text,
  owner_avatar_path text,
  owner_area_label text,
  owner_is_available boolean,
  distance_band text,
  sort_k1 numeric,
  sort_k2 numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 20);
  v_max integer := coalesce(p_max_distance_m, 10000);
  v_sort text := coalesce(p_sort, 'newest');
  v_centre extensions.geography;
  v_c1 numeric;
  v_c2 numeric;
  v_cid uuid;
begin
  if p_work_mode is not null and p_work_mode not in ('in_person', 'remote') then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  if v_max not in (5000, 10000, 25000, 50000) or v_sort not in ('newest', 'price', 'nearest') then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  if p_area_id is not null then
    select a.centre into v_centre from public.service_areas a where a.id = p_area_id and a.is_active;
    if v_centre is null then
      raise exception 'INVALID_ARGUMENT' using errcode = '22023';
    end if;
  end if;
  if v_centre is null and v_sort = 'nearest' then
    v_sort := 'newest';
  end if;
  if p_cursor is not null then
    begin
      v_c1 := split_part(p_cursor, '|', 1)::numeric;
      v_c2 := split_part(p_cursor, '|', 2)::numeric;
      v_cid := split_part(p_cursor, '|', 3)::uuid;
    exception when others then
      raise exception 'INVALID_CURSOR' using errcode = '22023';
    end;
    if v_c1 is null or v_c2 is null or v_cid is null then
      raise exception 'INVALID_CURSOR' using errcode = '22023';
    end if;
  end if;

  return query
  with visible as (
    -- The public-visibility rules of service_listings, repeated explicitly.
    -- Only the columns the result needs (not descriptions).
    select l.id, l.title, l.delivery_mode, l.price_type, l.price_idr, l.lead_time_text,
           l.published_at, l.owner_profile_id,
           p.display_name, p.avatar_path, p.area_label, c.name_id as category_name,
           ws.is_available, wl.service_point, wl.travel_radius_m
    from public.service_listings l
    join public.profiles p on p.id = l.owner_profile_id
    join public.categories c on c.id = l.category_id
    left join public.worker_settings ws on ws.profile_id = l.owner_profile_id
    left join public.worker_locations wl on wl.profile_id = l.owner_profile_id
    where l.status = 'active' and not l.is_hidden
      and p.status = 'active' and p.is_worker_enabled
      and c.is_active and c.policy_status = 'allowed'
      and (p_category_id is null or l.category_id = p_category_id)
      and (p_price_type is null or l.price_type = p_price_type)
      and (p_skill_id is null or exists (
        select 1 from public.service_listing_skills ls
        join public.skills s on s.id = ls.skill_id
        where ls.listing_id = l.id and ls.skill_id = p_skill_id
          and s.is_active and s.policy_status = 'allowed'))
  ),
  measured as (
    select v.*,
      -- Can the worker do this in person at all? ("either" without an area: no.)
      (v.delivery_mode in ('physical', 'either') and v.service_point is not null) as can_in_person
    from visible v
  ),
  near as (
    -- st_dwithin is a cheap pre-filter (1 m of slack: it can disagree with
    -- st_distance at the exact edge); the exact distance decides below and is
    -- computed only for listings near enough.
    select m.*,
      case when m.can_in_person and v_centre is not null
                and extensions.st_dwithin(m.service_point, v_centre, least(v_max, m.travel_radius_m) + 1)
           then extensions.st_distance(m.service_point, v_centre) end as metres
    from measured m
  ),
  placed as (
    -- Both radii (OQ-1): within the searcher's distance and the worker's own.
    select n.*,
      (n.metres is not null and n.metres <= v_max and n.metres <= n.travel_radius_m) as in_range
    from near n
  ),
  filtered as (
    select pl.*,
      case when pl.in_range then private.distance_band(pl.metres) end as band
    from placed pl
    where
      -- Work-mode filter. "Either" without an area counts as remote only.
      (p_work_mode is null
        or (p_work_mode = 'remote' and pl.delivery_mode in ('remote', 'either'))
        or (p_work_mode = 'in_person' and pl.can_in_person))
      -- With an area: in-person-only listings must be in range; in-person
      -- searches need range for "either" too. Remote work is never filtered.
      and (v_centre is null
        or pl.delivery_mode = 'remote'
        or pl.in_range
        or (pl.delivery_mode = 'either' and coalesce(p_work_mode, '') <> 'in_person'))
  ),
  keyed as (
    select f.*,
      (case v_sort
        when 'price' then case when f.price_type = 'quote' then 1 else 0 end
        when 'nearest' then case f.band when 'lte5' then 1 when '5_10' then 2
                                         when '10_25' then 3 when '25_50' then 4 else 5 end
        else 0 end)::numeric as k1,
      (case v_sort
        when 'price' then coalesce(f.price_idr, 0)::numeric
        -- Whole milliseconds: exact in JavaScript numbers, so cursors round-trip.
        else -floor(extract(epoch from f.published_at) * 1000)::numeric end) as k2
    from filtered f
  )
  select k.id, k.title, k.category_name, k.delivery_mode, k.price_type, k.price_idr,
         k.lead_time_text, k.published_at, k.owner_profile_id, k.display_name,
         k.avatar_path, k.area_label, k.is_available, k.band, k.k1, k.k2
  from keyed k
  where p_cursor is null or (k.k1, k.k2, k.id) > (v_c1, v_c2, v_cid)
  order by k.k1, k.k2, k.id
  limit v_limit;
end;
$$;

revoke all on function public.search_public_listings(uuid, uuid, text, public.listing_price_type, uuid, integer, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.search_public_listings(uuid, uuid, text, public.listing_price_type, uuid, integer, text, text, integer)
  to anon, authenticated;

-- The nearest-neighbourhood lookup (GPS button) is now also used by searchers,
-- signed in or not. It returns only public neighbourhood names for the
-- caller's own (rounded) position; nothing is stored.
create or replace function public.find_nearest_service_area(p_lat double precision, p_lng double precision)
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

grant execute on function public.find_nearest_service_area(double precision, double precision) to anon;
