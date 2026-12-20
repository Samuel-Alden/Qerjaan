-- M18 part A (ENG-07, MOD-01, OQ-8, OQ-22): reports and staff two-factor.
--
-- Product owner (2026-12-20):
-- * OQ-22: staff rights need a two-factor session (aal2, authenticator app).
-- * Staff roles are granted by SQL only (documented in DEPLOYMENT.md).
-- * Reporters hear that their report was reviewed (no details); reported
--   people are told when content is hidden or an account suspended (part B).
-- * Suspension closes and freezes the person's activity (part B).
-- Approved earlier: OQ-8 only safety and payment-dispute reports freeze an
-- engagement ("under review"); only moderators exit, to the previous state,
-- completed or cancelled (part B).
--
-- Reporter identity is never shown to the reported person, and nobody but
-- the reporter (and staff, part B) can read a report.
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE,
--   QJ429 RATE_LIMITED, P0002 TARGET_NOT_FOUND,
--   22023 INVALID_TARGET / INVALID_CATEGORY / INVALID_DESCRIPTION

-- ---------------------------------------------------------------------------
-- OQ-22: staff rights only with a two-factor session.
-- ---------------------------------------------------------------------------
create or replace function private.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
     and exists (
       select 1
       from public.staff_roles sr
       where sr.user_id = (select auth.uid())
         and sr.role in ('moderator', 'admin')
     );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
     and exists (
       select 1
       from public.staff_roles sr
       where sr.user_id = (select auth.uid())
         and sr.role = 'admin'
     );
$$;

-- Whether the caller holds a staff role at all (to show the security page);
-- grants no rights by itself.
create function public.am_i_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff_roles sr where sr.user_id = (select auth.uid()));
$$;

revoke all on function public.am_i_staff() from public, anon, authenticated;
grant execute on function public.am_i_staff() to authenticated;

-- ---------------------------------------------------------------------------
-- Reports (MOD-01)
-- ---------------------------------------------------------------------------
create type public.report_target_type as enum ('profile', 'listing', 'gig', 'message', 'engagement', 'review');
create type public.report_category as enum (
  'safety', 'fraud', 'prohibited_service', 'harassment', 'payment_dispute', 'other'
);
create type public.report_status as enum ('open', 'in_review', 'actioned', 'dismissed');

alter type public.notification_type add value if not exists 'engagement_under_review';

insert into public.app_config (key, value, description) values
  ('reports_per_day', '10',
   'Reports a profile may file per day (M18, anti-abuse).'),
  ('freeze_reports_per_day', '3',
   'Safety or payment-dispute reports that freeze an engagement, per profile per day (M18 security review).');

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_profile_id uuid not null references public.profiles (id) on delete cascade,
  target_type public.report_target_type not null,
  target_id uuid not null,
  -- Whose content or account it is (resolved at filing; staff use it).
  target_profile_id uuid references public.profiles (id) on delete set null,
  category public.report_category not null,
  description text
    check (description is null
           or (description = btrim(description) and char_length(description) between 1 and 2000
               and description ~ '\S'
               and description !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]')),
  status public.report_status not null default 'open',
  -- What the reported content looked like when reported (evidence: it may be
  -- edited or deleted later). Never shown to users.
  snapshot jsonb not null default '{}',
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  check ((status in ('actioned', 'dismissed')) = (resolved_at is not null))
);

-- One open report per reporter and target.
create unique index reports_one_open_per_target
  on public.reports (reporter_profile_id, target_type, target_id)
  where status in ('open', 'in_review');
create index reports_queue_idx on public.reports (status, created_at);
create index reports_target_idx on public.reports (target_type, target_id);
create index reports_target_profile_idx on public.reports (target_profile_id);

create trigger set_updated_at
  before update on public.reports
  for each row execute function private.set_updated_at();

alter table public.reports enable row level security;
-- No API grants: reporters read their own through get_my_reports(); staff
-- through the moderation RPCs (part B). The reported person never sees them.

-- OQ-8: the state an engagement had before a freeze, to restore it.
alter table public.engagements
  add column status_before_review public.engagement_status;

-- A block must not undo a freeze: under-review engagements stay for the
-- moderator (replaces the M13 trigger function).
create or replace function private.cancel_engagements_on_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('qerjaan.engagement_actor', '', true);
  update public.engagements set status = 'cancelled', cancelled_at = now(), cancel_reason = 'blocked'
  where status not in ('completed', 'cancelled', 'under_review')
    and ((client_profile_id = new.blocker_profile_id and worker_profile_id = new.blocked_profile_id)
      or (client_profile_id = new.blocked_profile_id and worker_profile_id = new.blocker_profile_id));
  return new;
end;
$$;

-- Files a report on something the caller can see. Returns its id. A second
-- report on the same target while one is open returns the open one (no
-- duplicate, no error that reveals anything).
create function public.create_report(
  p_target_type public.report_target_type,
  p_target_id uuid,
  p_category public.report_category,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_desc text;
  v_owner uuid;
  v_existing uuid;
  v_id uuid;
  v_eng public.engagements;
  v_peers uuid[] := private.block_peer_ids();
  v_snapshot jsonb := '{}';
  v_existing_category public.report_category;
begin
  if p_target_type is null or p_target_id is null then
    raise exception 'INVALID_TARGET' using errcode = '22023';
  end if;
  if p_category is null then
    raise exception 'INVALID_CATEGORY' using errcode = '22023';
  end if;
  if char_length(p_description) > 4000 then
    raise exception 'INVALID_DESCRIPTION' using errcode = '22023';
  end if;
  v_desc := nullif(btrim(p_description), '');
  if v_desc is not null and (char_length(v_desc) > 2000 or v_desc !~ '\S'
      or v_desc ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]') then
    raise exception 'INVALID_DESCRIPTION' using errcode = '22023';
  end if;

  -- Resolve the target's owner, only for things the caller can see.
  -- (Blocked pairs get the same "not found": blocks hide both ways.)
  case p_target_type
    when 'profile' then
      select p.id, jsonb_build_object('display_name', p.display_name, 'bio', p.bio)
      into v_owner, v_snapshot from public.profiles p
      where p.id = p_target_id and p.status = 'active' and p.id <> v_profile.id
        and not (p.id = any (v_peers));
    when 'listing' then
      select l.owner_profile_id, jsonb_build_object('title', l.title, 'description', l.description)
      into v_owner, v_snapshot from public.service_listings l
      join public.profiles p on p.id = l.owner_profile_id and p.status = 'active'
      where l.id = p_target_id and l.status = 'active' and not l.is_hidden
        and l.owner_profile_id <> v_profile.id and not (l.owner_profile_id = any (v_peers));
    when 'gig' then
      -- Gigs are visible to invited workers only.
      select g.client_profile_id, jsonb_build_object('title', g.title, 'description', g.description)
      into v_owner, v_snapshot from public.gig_requests g
      where g.id = p_target_id and g.client_profile_id <> v_profile.id
        and not (g.client_profile_id = any (v_peers))
        and exists (select 1 from public.invitations i
                    where i.gig_id = g.id and i.worker_profile_id = v_profile.id);
    when 'message' then
      select m.sender_profile_id, jsonb_build_object('body', m.body, 'sent_at', m.created_at)
      into v_owner, v_snapshot from public.messages m
      where m.id = p_target_id and m.sender_profile_id <> v_profile.id
        and private.can_read_conversation(m.conversation_id);
    when 'engagement' then
      select case when e.client_profile_id = v_profile.id then e.worker_profile_id else e.client_profile_id end,
             jsonb_build_object('status', e.status, 'price_idr', e.price_idr, 'due_at', e.due_at)
      into v_owner, v_snapshot from public.engagements e
      where e.id = p_target_id and v_profile.id in (e.client_profile_id, e.worker_profile_id);
    when 'review' then
      select r.reviewer_profile_id, jsonb_build_object('rating', r.rating, 'body', r.body)
      into v_owner, v_snapshot from public.reviews r
      where r.id = p_target_id and r.reviewer_profile_id <> v_profile.id
        and not (r.reviewer_profile_id = any (v_peers))
        and private.review_is_visible(r);
  end case;
  if v_owner is null then
    raise exception 'TARGET_NOT_FOUND' using errcode = 'P0002';
  end if;

  select r.id, r.category into v_existing, v_existing_category from public.reports r
  where r.reporter_profile_id = v_profile.id and r.target_type = p_target_type
    and r.target_id = p_target_id and r.status in ('open', 'in_review');
  if v_existing is not null then
    -- An open report on the same target: no duplicate. An escalation to a
    -- freezing category upgrades it (security review), anything else returns it.
    if not (p_target_type = 'engagement' and p_category in ('safety', 'payment_dispute')
            and v_existing_category not in ('safety', 'payment_dispute')) then
      return v_existing;
    end if;
    update public.reports set category = p_category, description = coalesce(v_desc, description)
    where id = v_existing;
    v_id := v_existing;
  else
    perform private.check_rate_limit(
      'report_write', v_profile.id::text,
      private.config_int('reports_per_day')::integer, interval '1 day'
    );
    insert into public.reports (reporter_profile_id, target_type, target_id, target_profile_id, category, description, snapshot)
    values (v_profile.id, p_target_type, p_target_id, v_owner, p_category, v_desc, v_snapshot)
    returning id into v_id;
  end if;

  -- OQ-8: a safety or payment-dispute report freezes an active engagement.
  if p_target_type = 'engagement' and p_category in ('safety', 'payment_dispute') then
    select e.* into v_eng from public.engagements e where e.id = p_target_id for update;
    if v_eng.status in ('confirmed', 'in_progress', 'completion_submitted') then
      -- Freezing costs more than a report (security review).
      perform private.check_rate_limit(
        'report_freeze', v_profile.id::text,
        private.config_int('freeze_reports_per_day')::integer, interval '1 day'
      );
      perform set_config('qerjaan.engagement_actor', '', true);
      update public.engagements set status_before_review = status, status = 'under_review'
      where id = v_eng.id;
      -- The other party learns the engagement is under review (never who reported).
      perform private.notify(v_owner, 'engagement_under_review', v_eng.invitation_id, v_eng.id);
    end if;
  end if;
  return v_id;
end;
$$;

revoke all on function public.create_report(public.report_target_type, uuid, public.report_category, text)
  from public, anon, authenticated;
grant execute on function public.create_report(public.report_target_type, uuid, public.report_category, text)
  to authenticated;

-- The caller's own reports and their status (no moderator details).
create function public.get_my_reports()
returns table (
  id uuid,
  target_type public.report_target_type,
  category public.report_category,
  status public.report_status,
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
  select r.id, r.target_type, r.category, r.status, r.created_at
  from public.reports r
  where r.reporter_profile_id = v_profile_id
  order by r.created_at desc, r.id
  limit 100;
end;
$$;

revoke all on function public.get_my_reports() from public, anon, authenticated;
grant execute on function public.get_my_reports() to authenticated;

-- Reviews need their id for reporting (adds the column: drop and recreate).
drop function public.get_profile_reviews(uuid, text, integer);
create function public.get_profile_reviews(p_profile_id uuid, p_role text, p_limit integer default 20)
returns table (
  id uuid,
  rating smallint,
  body text,
  reviewer_display_name text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_peers uuid[] := private.block_peer_ids();
begin
  if p_role is null or p_role not in ('worker', 'client') then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  if p_profile_id = any (v_peers)
     or not exists (select 1 from public.profiles p where p.id = p_profile_id and p.status = 'active') then
    return;
  end if;
  return query
  select r.id, r.rating, r.body,
         case when rv.status = 'active' then rv.display_name end,
         date_trunc('month', r.created_at)
  from public.reviews r
  join public.profiles rv on rv.id = r.reviewer_profile_id
  where r.reviewee_profile_id = p_profile_id and r.reviewee_role = p_role
    and not (r.reviewer_profile_id = any (v_peers))
    and private.review_is_visible(r)
  order by r.created_at desc, r.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

revoke all on function public.get_profile_reviews(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.get_profile_reviews(uuid, text, integer) to anon, authenticated;
