-- M6 (SK-03/04/05): service listings.
--
-- Product owner decisions (2026-12-18):
-- * In-person ('physical') and 'either' listings can be active only while the
--   worker has a service area and accepts in-person work. If that stops,
--   in-person-only listings are paused automatically.
-- * 1–5 skills, all from the listing's category (independent of profile skills).
-- * At most 20 non-archived listings; prices Rp1.000–Rp100.000.000 (app_config).
-- * Archive is final (read-only, kept for history); "duplicate" makes a new draft.
--
-- All writes go through the RPCs below (ADR-3).
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE / WORKER_NOT_ENABLED,
--   QJ403 EMAIL_NOT_CONFIRMED,
--   QJ409 LISTING_ARCHIVED / LISTING_HIDDEN / INVALID_TRANSITION,
--   QJ429 RATE_LIMITED (listing writes per hour, app_config),
--   P0002 LISTING_NOT_FOUND,
--   22023 LISTING_LIMIT_REACHED / INVALID_TITLE / INVALID_DESCRIPTION /
--         INVALID_PRICE / INVALID_LEAD_TIME / INVALID_SKILLS /
--         CATEGORY_NOT_AVAILABLE / PHYSICAL_REQUIRES_AREA / INVALID_ARGUMENT

create type public.listing_delivery_mode as enum ('physical', 'remote', 'either');
create type public.listing_price_type as enum ('fixed', 'starting', 'hourly', 'quote');
create type public.listing_status as enum ('draft', 'active', 'paused', 'archived');

insert into public.app_config (key, value, description) values
  ('listing_max_per_worker', '20',
   'Maximum non-archived service listings per worker (M6).'),
  ('listing_price_min_idr', '1000',
   'Lowest listing price in whole rupiah (M6).'),
  ('listing_price_max_idr', '100000000',
   'Highest listing price in whole rupiah (M6).'),
  ('listing_writes_per_hour', '60',
   'Listing creates, edits, duplicates and status changes per worker per hour (M6, anti-spam).');

create table public.service_listings (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete restrict,
  -- No control, zero-width or text-direction characters (look-alike/spoofed
  -- text); descriptions may contain line breaks and tabs.
  title text not null
    check (title = btrim(title) and char_length(title) between 5 and 100
           and title !~ '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]'),
  description text not null
    check (description = btrim(description) and char_length(description) between 20 and 4000
           and description !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]'),
  delivery_mode public.listing_delivery_mode not null,
  price_type public.listing_price_type not null,
  price_idr bigint check (price_idr is null or price_idr > 0),
  currency text not null default 'IDR' check (currency = 'IDR'),
  lead_time_text text
    check (lead_time_text is null
           or (lead_time_text = btrim(lead_time_text) and char_length(lead_time_text) between 1 and 100
               and lead_time_text !~ '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]')),
  status public.listing_status not null default 'draft',
  -- Why the system paused the listing (null when the owner did it).
  pause_reason text check (pause_reason in ('physical_unavailable')),
  -- Moderation (MOD-04); no write path until M18.
  is_hidden boolean not null default false,
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- "Quote required" has no price; every other price type has one.
  check ((price_type = 'quote') = (price_idr is null)),
  check ((status = 'archived') = (archived_at is not null)),
  check (pause_reason is null or status = 'paused')
);

create index service_listings_owner_idx on public.service_listings (owner_profile_id);
create index service_listings_status_category_idx on public.service_listings (status, category_id);

create table public.service_listing_skills (
  listing_id uuid not null references public.service_listings (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete restrict,
  primary key (listing_id, skill_id)
);

create index service_listing_skills_skill_idx on public.service_listing_skills (skill_id);

create trigger set_updated_at
  before update on public.service_listings
  for each row execute function private.set_updated_at();

alter table public.service_listings enable row level security;
alter table public.service_listing_skills enable row level security;

grant select (
  id, owner_profile_id, category_id, title, description, delivery_mode,
  price_type, price_idr, currency, lead_time_text, status, published_at, updated_at
) on public.service_listings to anon, authenticated;
-- Owner/moderator details: never needed publicly (public rows are always
-- active and not hidden).
grant select (pause_reason, is_hidden, archived_at) on public.service_listings to authenticated;
grant select (listing_id, skill_id) on public.service_listing_skills to anon, authenticated;

-- Public: active, not hidden, owner visible (active profile, chained through
-- profiles RLS) and offering services, category usable (chained).
create policy service_listings_select_public
  on public.service_listings for select to anon, authenticated
  using (
    status = 'active' and not is_hidden
    and exists (
      select 1 from public.profiles p
      where p.id = service_listings.owner_profile_id and p.is_worker_enabled
    )
    and exists (select 1 from public.categories c where c.id = service_listings.category_id)
  );

create policy service_listings_select_own
  on public.service_listings for select to authenticated
  using (owner_profile_id = (select private.current_profile_id()));

create policy service_listings_select_moderator
  on public.service_listings for select to authenticated
  using ((select private.is_moderator()));

-- A listing's skills are visible with the listing, for usable skills only.
create policy service_listing_skills_select_visible
  on public.service_listing_skills for select to anon, authenticated
  using (
    exists (select 1 from public.service_listings l where l.id = service_listing_skills.listing_id)
    and exists (select 1 from public.skills s where s.id = service_listing_skills.skill_id)
  );

-- ---------------------------------------------------------------------------
-- Helpers (not callable through the API)
-- ---------------------------------------------------------------------------

-- Fails closed: a missing or null setting is an error, never "no limit".
create function private.config_int(p_key text)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v bigint;
begin
  select (value #>> '{}')::bigint into v from public.app_config where key = p_key;
  if v is null then
    raise exception 'CONFIG_MISSING: %', p_key using errcode = 'P0001';
  end if;
  return v;
end;
$$;

revoke all on function private.config_int(text) from public, anon, authenticated;

-- The caller's active profile (worker or not), locked.
create function private.lock_my_active_profile()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  select * into v_profile
  from public.profiles p
  where p.owner_user_id = auth.uid() and p.status = 'active'
  for update;
  if v_profile.id is null then
    raise exception 'PROFILE_NOT_ACTIVE' using errcode = '42501';
  end if;
  return v_profile;
end;
$$;

revoke all on function private.lock_my_active_profile() from public, anon, authenticated;

-- Checks a listing's content (also used for drafts).
create function private.assert_listing_content(
  p_category_id uuid,
  p_title text,
  p_description text,
  p_price_type public.listing_price_type,
  p_price_idr bigint,
  p_lead_time_text text,
  p_skill_ids uuid[]
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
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
  if p_price_type is null then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;
  if p_price_type = 'quote' then
    if p_price_idr is not null then
      raise exception 'INVALID_PRICE' using errcode = '22023';
    end if;
  elsif p_price_idr is null
     or p_price_idr < private.config_int('listing_price_min_idr')
     or p_price_idr > private.config_int('listing_price_max_idr') then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;
  if p_lead_time_text is not null and (char_length(btrim(p_lead_time_text)) not between 1 and 100
     or p_lead_time_text ~ '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]') then
    raise exception 'INVALID_LEAD_TIME' using errcode = '22023';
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
  -- 1–5 distinct usable skills, all in the listing's category.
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

revoke all on function private.assert_listing_content(uuid, text, text, public.listing_price_type, bigint, text, uuid[])
  from public, anon, authenticated;

-- Everything that must hold for a listing to be active.
-- p_check_area = false skips the service-area rule (used when editing an
-- active listing without changing its delivery mode; see save_listing).
create function private.assert_listing_publishable(
  p_listing public.service_listings,
  p_profile public.profiles,
  p_check_area boolean default true
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not p_profile.is_worker_enabled then
    raise exception 'WORKER_NOT_ENABLED' using errcode = '42501';
  end if;
  if p_profile.contact_verified_at is null then
    raise exception 'EMAIL_NOT_CONFIRMED' using errcode = 'QJ403';
  end if;
  perform private.assert_listing_content(
    p_listing.category_id, p_listing.title, p_listing.description,
    p_listing.price_type, p_listing.price_idr, p_listing.lead_time_text,
    array(select ls.skill_id from public.service_listing_skills ls where ls.listing_id = p_listing.id)
  );
  if p_check_area and p_listing.delivery_mode in ('physical', 'either') and not exists (
    select 1
    from public.worker_locations l
    join public.worker_settings ws on ws.profile_id = l.profile_id
    where l.profile_id = p_profile.id and ws.accepts_physical
  ) then
    raise exception 'PHYSICAL_REQUIRES_AREA' using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.assert_listing_publishable(public.service_listings, public.profiles, boolean)
  from public, anon, authenticated;

-- Anti-spam: listing writes per worker per hour (counted for committed writes).
create function private.check_listing_write_rate(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_rate_limit(
    'listing_write', p_profile_id::text,
    private.config_int('listing_writes_per_hour')::integer, interval '1 hour'
  );
end;
$$;

revoke all on function private.check_listing_write_rate(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Creates (p_listing_id null) or updates a listing's content and skills.
-- New listings are drafts. An active listing must stay publishable.
create function public.save_listing(
  p_listing_id uuid,
  p_category_id uuid,
  p_title text,
  p_description text,
  p_delivery_mode public.listing_delivery_mode,
  p_price_type public.listing_price_type,
  p_price_idr bigint,
  p_lead_time_text text,
  p_skill_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_listing public.service_listings;
  v_id uuid;
  v_mode_changed boolean := true;
begin
  if not v_profile.is_worker_enabled then
    raise exception 'WORKER_NOT_ENABLED' using errcode = '42501';
  end if;
  if p_delivery_mode is null then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  perform private.check_listing_write_rate(v_profile.id);
  perform private.assert_listing_content(
    p_category_id, p_title, p_description, p_price_type, p_price_idr,
    nullif(btrim(p_lead_time_text), ''), p_skill_ids
  );

  if p_listing_id is null then
    if (select count(*) from public.service_listings l
        where l.owner_profile_id = v_profile.id and l.status <> 'archived')
       >= private.config_int('listing_max_per_worker') then
      raise exception 'LISTING_LIMIT_REACHED' using errcode = '22023';
    end if;
    insert into public.service_listings (
      owner_profile_id, category_id, title, description, delivery_mode,
      price_type, price_idr, lead_time_text
    ) values (
      v_profile.id, p_category_id, btrim(p_title), btrim(p_description), p_delivery_mode,
      p_price_type, p_price_idr, nullif(btrim(p_lead_time_text), '')
    )
    returning id into v_id;
  else
    select * into v_listing from public.service_listings l
    where l.id = p_listing_id and l.owner_profile_id = v_profile.id
    for update;
    if v_listing.id is null then
      raise exception 'LISTING_NOT_FOUND' using errcode = 'P0002';
    end if;
    if v_listing.status = 'archived' then
      raise exception 'LISTING_ARCHIVED' using errcode = 'QJ409';
    end if;
    v_mode_changed := v_listing.delivery_mode is distinct from p_delivery_mode;
    update public.service_listings set
      category_id = p_category_id,
      title = btrim(p_title),
      description = btrim(p_description),
      delivery_mode = p_delivery_mode,
      price_type = p_price_type,
      price_idr = p_price_idr,
      lead_time_text = nullif(btrim(p_lead_time_text), '')
    where id = p_listing_id;
    v_id := p_listing_id;
  end if;

  delete from public.service_listing_skills where listing_id = v_id;
  insert into public.service_listing_skills (listing_id, skill_id)
  select distinct v_id, x from unnest(p_skill_ids) as x where x is not null;

  -- An active listing must remain publishable after the edit. The service-area
  -- rule is checked only when the delivery mode changes, so a worker can still
  -- correct an active "either" listing after removing their area.
  select * into v_listing from public.service_listings where id = v_id;
  if v_listing.status = 'active' then
    perform private.assert_listing_publishable(v_listing, v_profile, v_mode_changed);
  end if;

  return v_id;
end;
$$;

revoke all on function public.save_listing(uuid, uuid, text, text, public.listing_delivery_mode, public.listing_price_type, bigint, text, uuid[])
  from public, anon, authenticated;
grant execute on function public.save_listing(uuid, uuid, text, text, public.listing_delivery_mode, public.listing_price_type, bigint, text, uuid[])
  to authenticated;

-- Status changes: draft→active (publish), paused→active, active→paused,
-- draft/active/paused→archived (final).
create function public.set_listing_status(p_listing_id uuid, p_status public.listing_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_listing public.service_listings;
begin
  select * into v_listing from public.service_listings l
  where l.id = p_listing_id and l.owner_profile_id = v_profile.id
  for update;
  if v_listing.id is null then
    raise exception 'LISTING_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform private.check_listing_write_rate(v_profile.id);

  if not (
    (v_listing.status in ('draft', 'paused') and p_status = 'active')
    or (v_listing.status = 'active' and p_status = 'paused')
    or (v_listing.status in ('draft', 'active', 'paused') and p_status = 'archived')
  ) then
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;

  if p_status = 'active' then
    perform private.assert_listing_publishable(v_listing, v_profile);
  end if;

  update public.service_listings set
    status = p_status,
    pause_reason = null,
    published_at = case when p_status = 'active' then coalesce(published_at, now()) else published_at end,
    archived_at = case when p_status = 'archived' then now() else null end
  where id = p_listing_id;
end;
$$;

revoke all on function public.set_listing_status(uuid, public.listing_status) from public, anon, authenticated;
grant execute on function public.set_listing_status(uuid, public.listing_status) to authenticated;

-- Copies one of the caller's listings (any status) into a new draft.
create function public.duplicate_listing(p_listing_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_listing public.service_listings;
  v_id uuid;
begin
  if not v_profile.is_worker_enabled then
    raise exception 'WORKER_NOT_ENABLED' using errcode = '42501';
  end if;
  select * into v_listing from public.service_listings l
  where l.id = p_listing_id and l.owner_profile_id = v_profile.id;
  if v_listing.id is null then
    raise exception 'LISTING_NOT_FOUND' using errcode = 'P0002';
  end if;
  -- Content a moderator hid must not come back as a fresh copy.
  if v_listing.is_hidden then
    raise exception 'LISTING_HIDDEN' using errcode = 'QJ409';
  end if;
  perform private.check_listing_write_rate(v_profile.id);
  if (select count(*) from public.service_listings l
      where l.owner_profile_id = v_profile.id and l.status <> 'archived')
     >= private.config_int('listing_max_per_worker') then
    raise exception 'LISTING_LIMIT_REACHED' using errcode = '22023';
  end if;

  insert into public.service_listings (
    owner_profile_id, category_id, title, description, delivery_mode,
    price_type, price_idr, lead_time_text
  ) values (
    v_profile.id, v_listing.category_id, v_listing.title, v_listing.description,
    v_listing.delivery_mode, v_listing.price_type, v_listing.price_idr, v_listing.lead_time_text
  )
  returning id into v_id;

  insert into public.service_listing_skills (listing_id, skill_id)
  select v_id, ls.skill_id from public.service_listing_skills ls where ls.listing_id = p_listing_id;

  return v_id;
end;
$$;

revoke all on function public.duplicate_listing(uuid) from public, anon, authenticated;
grant execute on function public.duplicate_listing(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Automatic pause: in-person-only listings stop when the worker can no longer
-- do in-person work (location deleted or "Di lokasi" turned off).
-- ---------------------------------------------------------------------------

create function private.pause_physical_listings(p_profile_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.service_listings
  set status = 'paused', pause_reason = 'physical_unavailable'
  where owner_profile_id = p_profile_id
    and status = 'active'
    and delivery_mode = 'physical';
$$;

revoke all on function private.pause_physical_listings(uuid) from public, anon, authenticated;

create function private.pause_physical_listings_on_location_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.pause_physical_listings(old.profile_id);
  return old;
end;
$$;

revoke all on function private.pause_physical_listings_on_location_delete() from public, anon, authenticated;

create trigger pause_physical_listings
  after delete on public.worker_locations
  for each row execute function private.pause_physical_listings_on_location_delete();

create function private.pause_physical_listings_on_settings_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.accepts_physical and not new.accepts_physical then
    perform private.pause_physical_listings(new.profile_id);
  end if;
  return new;
end;
$$;

revoke all on function private.pause_physical_listings_on_settings_change() from public, anon, authenticated;

create trigger pause_physical_listings
  after update of accepts_physical on public.worker_settings
  for each row execute function private.pause_physical_listings_on_settings_change();
