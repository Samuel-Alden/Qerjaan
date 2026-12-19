-- M11 (GIG-04, GIG-05, GIG-08): manual invitations.
--
-- Product owner decisions (2026-12-19):
-- * Manual invitations expire after 24 hours until notifications exist (M15);
--   automatic matching (M16) keeps the approved 2 hours (PRD-7).
-- * The client may add an optional note (≤ 500 characters) and an optional
--   proposed price (whole rupiah); final terms are agreed in M13.
-- * Workers may decline with an optional reason from a list; the client sees it.
-- * Invitations are sent from the "Cari pekerja" results and from a listing
--   ("Undang dengan layanan ini", OQ-9: always through a gig request).
-- * Approved earlier: OQ-2 exact address after acceptance; OQ-3 up to 3 active
--   (pending or accepted) invitations per gig; OQ-17 key fields lock while
--   invitations are active.
--
-- Eligibility is the M10 hard-filter set, moved into private.eligible_workers()
-- so the search and invitations cannot drift apart.
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE / CLIENT_NOT_ENABLED,
--   QJ409 GIG_NOT_OPEN / INVITATION_EXISTS / INVALID_TRANSITION /
--         INVITATION_EXPIRED / INVITATION_COOLDOWN,
--   (create_invitation returns null, without raising, for an ineligible
--    worker, so that attempt stays counted by the rate limiter)
--   QJ429 RATE_LIMITED, P0002 GIG_NOT_FOUND / INVITATION_NOT_FOUND,
--   22023 INVITATION_LIMIT_REACHED / INVALID_NOTE / INVALID_PRICE /
--         INVALID_LISTING / INVALID_DECLINE_REASON / INVALID_ARGUMENT

insert into public.app_config (key, value, description) values
  ('manual_invitation_expiry_hours', '24',
   'How long a manual invitation stays open, in hours (M11; 24 h until notifications exist in M15).'),
  ('invitation_writes_per_hour', '20',
   'Invitations sent and withdrawn per client per hour (M11, anti-spam).'),
  ('invitation_responses_per_hour', '60',
   'Invitation accepts, declines and releases per worker per hour (M11).'),
  ('invitation_ineligible_per_hour', '10',
   'Invitations refused as ineligible per client per hour (M11 security review: limits probing one worker).'),
  ('invitation_cooldown_hours', '24',
   'Hours before the same worker can be invited to the same gig again after a decline or withdrawal (M11, anti-spam).');

create type public.invitation_status as enum (
  'pending', 'accepted', 'declined', 'expired', 'withdrawn', 'closed', 'converted', 'abandoned'
);
create type public.invitation_decline_reason as enum (
  'too_far', 'not_available', 'price_too_low', 'not_my_skill', 'other'
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  gig_id uuid not null references public.gig_requests (id) on delete cascade,
  client_profile_id uuid not null references public.profiles (id) on delete cascade,
  worker_profile_id uuid not null references public.profiles (id) on delete cascade,
  -- Set when the client invited through one of the worker's listings (OQ-9).
  listing_id uuid references public.service_listings (id) on delete set null,
  status public.invitation_status not null default 'pending',
  note text
    check (note is null
           or (note = btrim(note) and char_length(note) between 1 and 500
               and note !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]')),
  proposed_price_idr bigint check (proposed_price_idr is null or proposed_price_idr > 0),
  currency text not null default 'IDR' check (currency = 'IDR'),
  expires_at timestamptz not null,
  responded_at timestamptz,
  decline_reason public.invitation_decline_reason,
  -- Why the system closed it.
  closed_reason text check (closed_reason in ('gig_closed', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (worker_profile_id <> client_profile_id),
  check (decline_reason is null or status = 'declined'),
  check (closed_reason is null or status = 'closed'),
  check ((status in ('accepted', 'declined')) <= (responded_at is not null))
);

-- GIG-08: one active invitation per worker and gig.
create unique index invitations_one_active_per_worker
  on public.invitations (gig_id, worker_profile_id)
  where status in ('pending', 'accepted');
create index invitations_worker_status_idx on public.invitations (worker_profile_id, status);
create index invitations_gig_status_idx on public.invitations (gig_id, status);
create index invitations_client_idx on public.invitations (client_profile_id);
create index invitations_listing_idx on public.invitations (listing_id) where listing_id is not null;

-- Append-only history of every status change (ARCHITECTURE §8.2).
create table public.invitation_events (
  id bigint generated always as identity primary key,
  invitation_id uuid not null references public.invitations (id) on delete cascade,
  from_status public.invitation_status,
  to_status public.invitation_status not null,
  -- The signed-in profile that caused it; null for system changes.
  actor_profile_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index invitation_events_invitation_idx on public.invitation_events (invitation_id);

create trigger set_updated_at
  before update on public.invitations
  for each row execute function private.set_updated_at();

alter table public.invitations enable row level security;
alter table public.invitation_events enable row level security;

-- No direct API access to either table (security review): every read goes
-- through the RPCs below, which hide blocked pairs, closed reasons and
-- moderation-hidden gigs. Moderator reads arrive with the moderation tools (M18).

create function private.log_invitation_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The RPCs name the acting profile for this transaction; anything else
  -- (lazy expiry, gig close, block) is logged as a system change (null).
  if tg_op = 'INSERT' then
    insert into public.invitation_events (invitation_id, from_status, to_status, actor_profile_id)
    values (new.id, null, new.status, nullif(current_setting('qerjaan.invitation_actor', true), '')::uuid);
  elsif new.status is distinct from old.status then
    insert into public.invitation_events (invitation_id, from_status, to_status, actor_profile_id)
    values (new.id, old.status, new.status,
            case when new.status in ('expired', 'closed') then null
                 else nullif(current_setting('qerjaan.invitation_actor', true), '')::uuid end);
  end if;
  return new;
end;
$$;

revoke all on function private.log_invitation_event() from public, anon, authenticated;

create trigger log_invitation_event
  after insert or update of status on public.invitations
  for each row execute function private.log_invitation_event();

-- The caller's active profile id (reads; no lock). Suspended accounts read nothing.
create function private.my_active_profile_id()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  select p.id into v_id from public.profiles p
  where p.owner_user_id = auth.uid() and p.status = 'active';
  if v_id is null then
    raise exception 'PROFILE_NOT_ACTIVE' using errcode = '42501';
  end if;
  return v_id;
end;
$$;

revoke all on function private.my_active_profile_id() from public, anon, authenticated;

-- Lazy expiry (ADR-5): a pending invitation past expires_at is expired, even
-- before anything rewrites its status.
create function private.invitation_effective_status(p_inv public.invitations)
returns public.invitation_status
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_inv.status = 'pending' and p_inv.expires_at <= now()
              then 'expired'::public.invitation_status else p_inv.status end;
$$;

revoke all on function private.invitation_effective_status(public.invitations) from public, anon, authenticated;

-- Writes the lazily expired status of a gig's pending invitations.
create function private.expire_stale_invitations(p_gig_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.invitations set status = 'expired'
  where gig_id = p_gig_id and status = 'pending' and expires_at <= now();
$$;

revoke all on function private.expire_stale_invitations(uuid) from public, anon, authenticated;

-- OQ-17: replaces the M9 stub. Active = pending (not expired) or accepted.
create or replace function private.gig_has_active_invitations(p_gig_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.invitations i
    where i.gig_id = p_gig_id
      and (i.status = 'accepted' or (i.status = 'pending' and i.expires_at > now()))
  );
$$;

-- Closing a gig closes its open invitations.
create function private.close_invitations_on_gig_close()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'open' and new.status <> 'open' then
    update public.invitations set status = 'closed', closed_reason = 'gig_closed'
    where gig_id = new.id and status in ('pending', 'accepted');
  end if;
  return new;
end;
$$;

revoke all on function private.close_invitations_on_gig_close() from public, anon, authenticated;

create trigger close_invitations_on_gig_close
  after update of status on public.gig_requests
  for each row execute function private.close_invitations_on_gig_close();

-- A block closes open invitations between the two, in either direction.
create function private.close_invitations_on_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.invitations set status = 'closed', closed_reason = 'blocked'
  where status in ('pending', 'accepted')
    and ((client_profile_id = new.blocker_profile_id and worker_profile_id = new.blocked_profile_id)
      or (client_profile_id = new.blocked_profile_id and worker_profile_id = new.blocker_profile_id));
  return new;
end;
$$;

revoke all on function private.close_invitations_on_block() from public, anon, authenticated;

create trigger close_invitations_on_block
  after insert on public.blocks
  for each row execute function private.close_invitations_on_block();

-- ---------------------------------------------------------------------------
-- Eligibility (M10 hard filters), shared by the search and invitations.
-- p_worker narrows to one worker. Callers check ownership and gig status.
-- ---------------------------------------------------------------------------
create function private.eligible_workers(
  p_gig public.gig_requests,
  p_client uuid,
  p_worker uuid default null
)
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
stable
security definer
set search_path = ''
as $$
declare
  v_point extensions.geography;
  v_radius integer;
  v_from timestamptz;
  v_to timestamptz;
  v_required integer;
begin
  if p_gig.delivery_mode = 'physical' then
    select gl.task_point, gl.search_radius_m into v_point, v_radius
    from public.gig_locations gl where gl.gig_id = p_gig.id;
    if v_point is null then
      return;  -- an open in-person gig always has a location; be safe
    end if;
  end if;

  -- The gig's period, for the unavailability check (null for flexible).
  v_from := case p_gig.schedule_type
    when 'at' then p_gig.starts_at
    when 'window' then p_gig.starts_at
    when 'deadline' then now()
  end;
  v_to := case p_gig.schedule_type
    when 'at' then p_gig.starts_at
    when 'window' then p_gig.ends_at
    when 'deadline' then p_gig.deadline_at
  end;

  -- Usable required skills (allowed and active, in an allowed category).
  select count(*) into v_required
  from public.gig_request_skills gs
  join public.skills s on s.id = gs.skill_id
  join public.categories c on c.id = s.category_id
  where gs.gig_id = p_gig.id and s.is_active and s.policy_status = 'allowed'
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
    where gs.gig_id = p_gig.id and s.is_active and s.policy_status = 'allowed'
      and c.is_active and c.policy_status = 'allowed'
  ),
  base as (
    select p.id, p.display_name, p.avatar_path, p.area_label, p.timezone,
           (select count(*)::integer from public.profile_skills ps
            where ps.profile_id = p.id and ps.skill_id in (select skill_id from gig_skills)) as matched
    from public.profiles p
    -- No settings row yet means the table defaults: available, remote only.
    left join public.worker_settings ws on ws.profile_id = p.id
    join public.categories c on c.id = p_gig.category_id
    where p.status = 'active' and p.is_worker_enabled and p.contact_verified_at is not null
      and (p_worker is null or p.id = p_worker)
      and coalesce(ws.is_available, true)
      and p.id <> p_client
      and not private.is_blocked(p_client, p.id)
      and c.is_active and c.policy_status = 'allowed'
      and case p_gig.delivery_mode when 'physical' then coalesce(ws.accepts_physical, false)
                                   else coalesce(ws.accepts_remote, true) end
  ),
  skilled as (
    select b.* from base b where b.matched >= 1
  ),
  placed as (
    -- Both radii (OQ-1). st_dwithin pre-filters with 1 m of slack; the exact
    -- distance decides. Remote gigs: no distance (MAT-05).
    select sk.*,
      case when p_gig.delivery_mode = 'physical'
           then extensions.st_distance(wl.service_point, v_point) end as metres
    from skilled sk
    left join public.worker_locations wl on wl.profile_id = sk.id
    where p_gig.delivery_mode = 'remote'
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
        and l.category_id = p_gig.category_id
        and (case p_gig.delivery_mode when 'physical' then l.delivery_mode in ('physical', 'either')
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
    where not (p_gig.budget_is_strict
               and pr.l_type in ('fixed', 'starting')
               and pr.l_price > p_gig.budget_max_idr)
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

revoke all on function private.eligible_workers(public.gig_requests, uuid, uuid) from public, anon, authenticated;

-- The M10 search, now a thin wrapper (same signature and behaviour).
create or replace function public.search_eligible_workers(p_gig_id uuid)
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
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  -- Read-only: no row lock on the caller's profile (M10 security review).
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

  return query select * from private.eligible_workers(v_gig, v_profile_id, null);
end;
$$;

-- ---------------------------------------------------------------------------
-- Client: invite
-- ---------------------------------------------------------------------------

-- Returns the new invitation's id, or null when the worker is not eligible
-- (one neutral answer for every reason, a block included). Returning instead
-- of raising keeps that attempt counted by the rate limiter, which limits
-- probing one worker's area or free dates (security review).
create function public.create_invitation(
  p_gig_id uuid,
  p_worker_profile_id uuid,
  p_note text default null,
  p_proposed_price_idr bigint default null,
  p_listing_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_client_profile();
  v_gig public.gig_requests;
  v_note text := nullif(btrim(p_note), '');
  v_id uuid;
begin
  perform private.check_rate_limit(
    'invitation_write', v_profile.id::text,
    private.config_int('invitation_writes_per_hour')::integer, interval '1 hour'
  );

  select g.* into v_gig from public.gig_requests g
  where g.id = p_gig_id and g.client_profile_id = v_profile.id
  for update;
  if v_gig.id is null then
    raise exception 'GIG_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_gig.status <> 'open' or v_gig.is_hidden or private.gig_is_expired(v_gig) then
    raise exception 'GIG_NOT_OPEN' using errcode = 'QJ409';
  end if;

  if v_note is not null and (char_length(v_note) > 500
      or v_note ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]') then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;
  if p_proposed_price_idr is not null
     and (p_proposed_price_idr < private.config_int('gig_budget_min_idr')
          or p_proposed_price_idr > private.config_int('gig_budget_max_idr')) then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;
  if p_listing_id is not null and not exists (
    select 1 from public.service_listings l
    where l.id = p_listing_id and l.owner_profile_id = p_worker_profile_id
      and l.status = 'active' and not l.is_hidden
  ) then
    raise exception 'INVALID_LISTING' using errcode = '22023';
  end if;

  perform private.expire_stale_invitations(v_gig.id);

  if exists (
    select 1 from public.invitations i
    where i.gig_id = v_gig.id and i.worker_profile_id = p_worker_profile_id
      and i.status in ('pending', 'accepted')
  ) then
    raise exception 'INVITATION_EXISTS' using errcode = 'QJ409';
  end if;
  -- Anti-spam: no re-invite soon after the worker declined or the client withdrew.
  if exists (
    select 1 from public.invitations i
    where i.gig_id = v_gig.id and i.worker_profile_id = p_worker_profile_id
      and i.status in ('declined', 'withdrawn')
      and i.updated_at > now() - make_interval(hours => private.config_int('invitation_cooldown_hours')::integer)
  ) then
    raise exception 'INVITATION_COOLDOWN' using errcode = 'QJ409';
  end if;
  if (select count(*) from public.invitations i
      where i.gig_id = v_gig.id and i.status in ('pending', 'accepted'))
     >= private.config_int('manual_max_active_invitations') then
    raise exception 'INVITATION_LIMIT_REACHED' using errcode = '22023';
  end if;

  if not exists (
    select 1 from private.eligible_workers(v_gig, v_profile.id, p_worker_profile_id)
  ) then
    -- Counted (and committed, because nothing is raised) in its own bucket.
    perform private.check_rate_limit(
      'invitation_ineligible', v_profile.id::text,
      private.config_int('invitation_ineligible_per_hour')::integer, interval '1 hour'
    );
    return null;
  end if;

  perform set_config('qerjaan.invitation_actor', v_profile.id::text, true);
  insert into public.invitations (
    gig_id, client_profile_id, worker_profile_id, listing_id, note,
    proposed_price_idr, expires_at
  ) values (
    v_gig.id, v_profile.id, p_worker_profile_id, p_listing_id, v_note,
    p_proposed_price_idr,
    now() + make_interval(hours => private.config_int('manual_invitation_expiry_hours')::integer)
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.create_invitation(uuid, uuid, text, bigint, uuid) from public, anon, authenticated;
grant execute on function public.create_invitation(uuid, uuid, text, bigint, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Ending an invitation: the client withdraws a pending one; either party
-- releases an accepted one before terms exist (so slots and the OQ-17 lock
-- cannot be held hostage; security review).
-- ---------------------------------------------------------------------------
create function public.withdraw_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_inv public.invitations;
begin
  perform private.check_rate_limit(
    'invitation_write', v_profile.id::text,
    private.config_int('invitation_writes_per_hour')::integer, interval '1 hour'
  );
  select i.* into v_inv from public.invitations i
  where i.id = p_invitation_id and i.client_profile_id = v_profile.id
  for update;
  if v_inv.id is null then
    raise exception 'INVITATION_NOT_FOUND' using errcode = 'P0002';
  end if;
  if private.invitation_effective_status(v_inv) <> 'pending' then
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;
  perform set_config('qerjaan.invitation_actor', v_profile.id::text, true);
  update public.invitations set status = 'withdrawn' where id = v_inv.id;
end;
$$;

revoke all on function public.withdraw_invitation(uuid) from public, anon, authenticated;
grant execute on function public.withdraw_invitation(uuid) to authenticated;

create function public.release_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_inv public.invitations;
begin
  perform private.check_rate_limit(
    'invitation_respond', v_profile.id::text,
    private.config_int('invitation_responses_per_hour')::integer, interval '1 hour'
  );
  select i.* into v_inv from public.invitations i
  where i.id = p_invitation_id
    and (i.client_profile_id = v_profile.id or i.worker_profile_id = v_profile.id)
  for update;
  if v_inv.id is null then
    raise exception 'INVITATION_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_inv.status <> 'accepted' then
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;
  perform set_config('qerjaan.invitation_actor', v_profile.id::text, true);
  update public.invitations set status = 'abandoned' where id = v_inv.id;
end;
$$;

revoke all on function public.release_invitation(uuid) from public, anon, authenticated;
grant execute on function public.release_invitation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Worker: accept or decline
-- ---------------------------------------------------------------------------
create function public.respond_invitation(
  p_invitation_id uuid,
  p_accept boolean,
  p_decline_reason public.invitation_decline_reason default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_gig_id uuid;
  v_inv public.invitations;
  v_gig public.gig_requests;
begin
  if p_accept is null or (p_accept and p_decline_reason is not null) then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  perform private.check_rate_limit(
    'invitation_respond', v_profile.id::text,
    private.config_int('invitation_responses_per_hour')::integer, interval '1 hour'
  );
  -- Only the invited worker: anyone else (the client included) gets "not found".
  select i.gig_id into v_gig_id from public.invitations i
  where i.id = p_invitation_id and i.worker_profile_id = v_profile.id;
  if v_gig_id is null then
    raise exception 'INVITATION_NOT_FOUND' using errcode = 'P0002';
  end if;
  -- Lock the gig before the invitation, in the same order as the gig-close
  -- trigger, so a concurrent cancel cannot deadlock with an accept.
  select g.* into v_gig from public.gig_requests g where g.id = v_gig_id for update;
  select i.* into v_inv from public.invitations i where i.id = p_invitation_id for update;

  if v_inv.status = 'pending' and v_inv.expires_at <= now() then
    raise exception 'INVITATION_EXPIRED' using errcode = 'QJ409';
  end if;
  if v_inv.status <> 'pending' then
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;

  perform set_config('qerjaan.invitation_actor', v_profile.id::text, true);
  if p_accept then
    if v_gig.status <> 'open' or v_gig.is_hidden or private.gig_is_expired(v_gig) then
      raise exception 'GIG_NOT_OPEN' using errcode = 'QJ409';
    end if;
    if not v_profile.is_worker_enabled
       or private.is_blocked(v_inv.client_profile_id, v_profile.id)
       or not exists (select 1 from public.profiles p
                      where p.id = v_inv.client_profile_id and p.status = 'active') then
      raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
    end if;
    update public.invitations set status = 'accepted', responded_at = now()
    where id = v_inv.id;
  else
    update public.invitations set
      status = 'declined', responded_at = now(), decline_reason = p_decline_reason
    where id = v_inv.id;
  end if;
end;
$$;

revoke all on function public.respond_invitation(uuid, boolean, public.invitation_decline_reason)
  from public, anon, authenticated;
grant execute on function public.respond_invitation(uuid, boolean, public.invitation_decline_reason)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Reads (active callers only; blocked pairs and hidden gigs are left out)
-- ---------------------------------------------------------------------------

-- The client's invitations for one of their gigs. Invitations with someone the
-- client is blocked with are left out (no "closed because blocked" signal).
create function public.get_gig_invitations(p_gig_id uuid)
returns table (
  id uuid,
  worker_profile_id uuid,
  worker_display_name text,
  worker_avatar_path text,
  status public.invitation_status,
  decline_reason public.invitation_decline_reason,
  note text,
  proposed_price_idr bigint,
  expires_at timestamptz,
  responded_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := private.my_active_profile_id();
begin
  if not exists (select 1 from public.gig_requests g
                 where g.id = p_gig_id and g.client_profile_id = v_profile_id) then
    raise exception 'GIG_NOT_FOUND' using errcode = 'P0002';
  end if;
  return query
  select i.id, i.worker_profile_id,
         -- Profiles that are no longer active come without name or photo.
         case when p.status = 'active' then p.display_name end,
         case when p.status = 'active' then p.avatar_path end,
         private.invitation_effective_status(i), i.decline_reason, i.note,
         i.proposed_price_idr, i.expires_at, i.responded_at, i.created_at
  from public.invitations i
  join public.profiles p on p.id = i.worker_profile_id
  where i.gig_id = p_gig_id
    and not private.is_blocked(v_profile_id, i.worker_profile_id)
  order by i.created_at desc, i.id;
end;
$$;

revoke all on function public.get_gig_invitations(uuid) from public, anon, authenticated;
grant execute on function public.get_gig_invitations(uuid) to authenticated;

-- The worker's inbox. Invitations from people they are blocked with, from
-- inactive clients and for moderation-hidden gigs are left out.
create function public.get_my_invitations()
returns table (
  id uuid,
  gig_title text,
  gig_delivery_mode public.gig_delivery_mode,
  gig_area_label text,
  client_display_name text,
  status public.invitation_status,
  expires_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := private.my_active_profile_id();
begin
  return query
  select i.id, g.title, g.delivery_mode, g.area_label, c.display_name,
         private.invitation_effective_status(i), i.expires_at, i.created_at
  from public.invitations i
  join public.gig_requests g on g.id = i.gig_id
  join public.profiles c on c.id = i.client_profile_id
  where i.worker_profile_id = v_profile_id
    and c.status = 'active'
    and not g.is_hidden
    and not private.is_blocked(v_profile_id, c.id)
  order by (private.invitation_effective_status(i) in ('pending', 'accepted')) desc,
           i.created_at desc, i.id;
end;
$$;

revoke all on function public.get_my_invitations() from public, anon, authenticated;
grant execute on function public.get_my_invitations() to authenticated;

-- One invitation, for the invited worker: the gig details they need, a
-- distance band, and the exact place only while an accepted invitation is
-- live (gig open, not hidden, not past its date) or terms are agreed (OQ-2).
-- Never coordinates.
create function public.get_invitation(p_invitation_id uuid)
returns table (
  id uuid,
  status public.invitation_status,
  expires_at timestamptz,
  responded_at timestamptz,
  decline_reason public.invitation_decline_reason,
  note text,
  proposed_price_idr bigint,
  client_profile_id uuid,
  client_display_name text,
  client_avatar_path text,
  gig_id uuid,
  gig_title text,
  gig_description text,
  gig_deliverables text,
  category_name text,
  skill_names text[],
  delivery_mode public.gig_delivery_mode,
  budget_type public.gig_budget_type,
  budget_min_idr bigint,
  budget_max_idr bigint,
  schedule_type public.gig_schedule_type,
  starts_at timestamptz,
  ends_at timestamptz,
  deadline_at timestamptz,
  area_label text,
  distance_band text,
  area_name text,
  address_text text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := private.my_active_profile_id();
begin
  return query
  with inv as (
    select i.*, g.status as g_status, g.is_hidden as g_hidden,
           private.gig_is_expired(g) as g_expired
    from public.invitations i
    join public.gig_requests g on g.id = i.gig_id
    where i.id = p_invitation_id and i.worker_profile_id = v_profile_id
  ),
  released as (
    select inv.*,
           (inv.status = 'converted'
            or (inv.status = 'accepted' and inv.g_status = 'open' and not inv.g_expired)) as show_place
    from inv
  )
  select r.id,
         private.invitation_effective_status(
           (select i2 from public.invitations i2 where i2.id = r.id)),
         r.expires_at, r.responded_at,
         r.decline_reason, r.note, r.proposed_price_idr,
         c.id, c.display_name, c.avatar_path,
         g.id, g.title, g.description, g.deliverables, cat.name_id,
         array(select s.name_id from public.gig_request_skills gs
               join public.skills s on s.id = gs.skill_id
               where gs.gig_id = g.id order by s.name_id),
         g.delivery_mode, g.budget_type, g.budget_min_idr, g.budget_max_idr,
         g.schedule_type, g.starts_at, g.ends_at, g.deadline_at,
         g.area_label,
         private.distance_band(extensions.st_distance(wl.service_point, gl.task_point)),
         case when r.show_place then sa.name end,
         case when r.show_place then gl.address_text end
  from released r
  join public.gig_requests g on g.id = r.gig_id
  join public.categories cat on cat.id = g.category_id
  join public.profiles c on c.id = r.client_profile_id
  left join public.gig_locations gl on gl.gig_id = g.id
  left join public.service_areas sa on sa.id = gl.service_area_id
  left join public.worker_locations wl on wl.profile_id = r.worker_profile_id
  where c.status = 'active'
    and not r.g_hidden
    and not private.is_blocked(v_profile_id, c.id);
end;
$$;

revoke all on function public.get_invitation(uuid) from public, anon, authenticated;
grant execute on function public.get_invitation(uuid) to authenticated;
