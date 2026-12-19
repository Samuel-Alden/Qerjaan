-- M8 (MOD-02, part): blocks.
--
-- Product owner decisions (2026-12-19):
-- * A block hides both people from each other while signed in (profiles,
--   listings, listing search). Signed-out visitors are not affected.
-- * The blocked person is never told. Block RPCs answer the same way whether or
--   not the other person has blocked the caller.
-- * Users block from a profile and manage (unblock) from a dashboard list.
-- * Limits: 30 block/unblock actions per hour, at most 500 blocked accounts.
--
-- Closing invitations and locking conversations on block arrive with those
-- tables (M11/M12); private.is_blocked() is the shared check for them and for
-- matching (M10).
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE,
--   QJ429 RATE_LIMITED, P0002 PROFILE_NOT_FOUND,
--   22023 CANNOT_BLOCK_SELF / BLOCK_LIMIT_REACHED / INVALID_ARGUMENT

insert into public.app_config (key, value, description) values
  ('block_max_per_profile', '500',
   'Maximum accounts one profile can block (M8).'),
  ('block_writes_per_hour', '30',
   'Block and unblock actions per profile per hour (M8, anti-abuse).');

create table public.blocks (
  blocker_profile_id uuid not null references public.profiles (id) on delete cascade,
  blocked_profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_profile_id, blocked_profile_id),
  constraint blocks_not_self check (blocker_profile_id <> blocked_profile_id)
);

comment on table public.blocks is
  'Who blocked whom (MOD-02). Visible only to the blocker; writes only via block_profile/unblock_profile.';

-- The reverse direction ("who blocked me") for private.is_blocked/block_peer_ids.
create index blocks_blocked_idx on public.blocks (blocked_profile_id);

alter table public.blocks enable row level security;

grant select (blocker_profile_id, blocked_profile_id, created_at) on public.blocks to authenticated;

-- The blocker sees their own blocks; nobody sees who blocked them.
create policy blocks_select_own
  on public.blocks for select to authenticated
  using (blocker_profile_id = (select private.current_profile_id()));

create policy blocks_select_moderator
  on public.blocks for select to authenticated
  using ((select private.is_moderator()));

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- True when either profile has blocked the other. Not callable through the API;
-- used by RPCs (invitations, messages, matching) from M10 on.
create function private.is_blocked(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_profile_id = p_a and b.blocked_profile_id = p_b)
       or (b.blocker_profile_id = p_b and b.blocked_profile_id = p_a)
  );
$$;

revoke all on function private.is_blocked(uuid, uuid) from public, anon, authenticated;

-- Profiles blocked in either direction with the caller; empty when signed out
-- or before onboarding. SECURITY DEFINER because the reverse direction is not
-- visible to the caller under RLS. Executable by authenticated only because the
-- profiles policy below calls it; the private schema is not exposed by the API.
create function private.block_peer_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select private.current_profile_id() as id)
  select coalesce(array_agg(peer), '{}'::uuid[])
  from (
    select b.blocked_profile_id as peer
    from public.blocks b, me where b.blocker_profile_id = me.id
    union
    select b.blocker_profile_id
    from public.blocks b, me where b.blocked_profile_id = me.id
  ) peers;
$$;

revoke all on function private.block_peer_ids() from public, anon, authenticated;
grant execute on function private.block_peer_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- Hiding: signed-in users do not see profiles they are blocked with. Business
-- details, worker settings, profile skills, listings and listing skills (and
-- the public_profiles view, security_invoker) all check profiles under RLS, so
-- they follow automatically. Own profiles and moderators use their own policies.
-- anon keeps the plain rule (and has no access to the private schema).
-- ---------------------------------------------------------------------------

drop policy profiles_select_active on public.profiles;

create policy profiles_select_active_anon
  on public.profiles for select to anon
  using (status = 'active');

create policy profiles_select_active_authenticated
  on public.profiles for select to authenticated
  using (
    status = 'active'
    -- coalesce() keeps the subquery a once-per-statement scalar (an InitPlan).
    and not (id = any (coalesce((select private.block_peer_ids()), '{}'::uuid[])))
  );

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

create function public.block_profile(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me public.profiles;
begin
  v_me := private.lock_my_active_profile();
  if p_profile_id is null then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  if p_profile_id = v_me.id then
    raise exception 'CANNOT_BLOCK_SELF' using errcode = '22023';
  end if;
  perform private.check_rate_limit(
    'block_writes', v_me.id::text,
    private.config_int('block_writes_per_hour')::integer, interval '1 hour'
  );
  -- Only active (public) profiles can be blocked: a non-active profile gets the
  -- same answer as an unknown id, so this cannot confirm hidden profiles. The
  -- answer never depends on whether the target has blocked the caller.
  if not exists (
    select 1 from public.profiles p where p.id = p_profile_id and p.status = 'active'
  ) then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.blocks b
    where b.blocker_profile_id = v_me.id and b.blocked_profile_id = p_profile_id
  ) then
    return;
  end if;
  if (select count(*) from public.blocks b where b.blocker_profile_id = v_me.id)
     >= private.config_int('block_max_per_profile') then
    raise exception 'BLOCK_LIMIT_REACHED' using errcode = '22023';
  end if;
  insert into public.blocks (blocker_profile_id, blocked_profile_id)
  values (v_me.id, p_profile_id)
  on conflict do nothing;
end;
$$;

revoke all on function public.block_profile(uuid) from public, anon, authenticated;
grant execute on function public.block_profile(uuid) to authenticated;

create function public.unblock_profile(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me public.profiles;
begin
  v_me := private.lock_my_active_profile();
  if p_profile_id is null then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  perform private.check_rate_limit(
    'block_writes', v_me.id::text,
    private.config_int('block_writes_per_hour')::integer, interval '1 hour'
  );
  delete from public.blocks b
  where b.blocker_profile_id = v_me.id and b.blocked_profile_id = p_profile_id;
end;
$$;

revoke all on function public.unblock_profile(uuid) from public, anon, authenticated;
grant execute on function public.unblock_profile(uuid) to authenticated;

-- The caller's blocks with the blocked profile's name and avatar (those
-- profiles are hidden from the caller under RLS, so the list needs this).
create function public.get_my_blocks()
returns table (
  profile_id uuid,
  display_name text,
  avatar_path text,
  blocked_at timestamptz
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
  -- Profiles that stopped being active since the block keep their row (so it
  -- can be lifted) but not their name or avatar.
  select b.blocked_profile_id,
         case when p.status = 'active' then p.display_name end,
         case when p.status = 'active' then p.avatar_path end,
         b.created_at
  from public.blocks b
  join public.profiles p on p.id = b.blocked_profile_id
  where b.blocker_profile_id = v_me
  order by b.created_at desc, b.blocked_profile_id;
end;
$$;

revoke all on function public.get_my_blocks() from public, anon, authenticated;
grant execute on function public.get_my_blocks() to authenticated;

-- ---------------------------------------------------------------------------
-- Listing search: also hide listings of profiles blocked with the caller.
-- (Same function as M7 plus the v_peers filter; grants are kept.)
-- ---------------------------------------------------------------------------

create or replace function public.search_public_listings(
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
  -- M8: profiles blocked in either direction with the caller (empty when signed out).
  v_peers uuid[] := private.block_peer_ids();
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
      and not (l.owner_profile_id = any (v_peers))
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
