-- M13 (ENG-01, ENG-02, ENG-05): agreement terms and engagement creation.
--
-- Approved earlier: OQ-6 terms must be agreed within 24 h of acceptance
-- (otherwise the invitation is abandoned); OQ-19 fixed total, or hourly rate
-- plus estimated hours (whole rupiah); OQ-3 when an engagement is confirmed,
-- the gig's other open invitations close.
--
-- Recommended overnight by engineering, pending product-owner confirmation
-- (DECISIONS M13-ENGAGEMENTS):
-- * Proposing a version counts as the proposer's confirmation; the other
--   party's confirmation of that same version creates the engagement.
-- * OQ-24: a block cancels the two people's active engagements (system
--   cancellation, reason 'blocked'), since they can no longer message.
-- * The due date is required and in the future.
--
-- Payments are arranged outside the app; nothing here records or moves money
-- (the UI shows the payment disclaimer, ENG-05).
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE,
--   QJ409 INVALID_TRANSITION / TERMS_OUTDATED / TERMS_EXPIRED / GIG_NOT_OPEN /
--         ALREADY_CONFIRMED,
--   QJ429 RATE_LIMITED, P0002 INVITATION_NOT_FOUND / ENGAGEMENT_NOT_FOUND,
--   22023 INVALID_SCOPE / INVALID_DELIVERABLES / INVALID_PRICE / INVALID_HOURS /
--         INVALID_DUE_DATE / INVALID_PAYMENT_NOTE / INVALID_ARGUMENT /
--         OVER_STRICT_BUDGET / TERMS_LIMIT_REACHED

insert into public.app_config (key, value, description) values
  ('terms_writes_per_hour', '30',
   'Terms proposals and confirmations per profile per hour (M13).'),
  ('terms_max_estimated_hours', '1000',
   'Largest estimated number of hours in hourly terms (M13).'),
  ('terms_max_versions', '20',
   'Most terms versions per invitation (M13 security review: bounds payloads and re-proposal griefing).');

create type public.agreement_price_type as enum ('fixed', 'hourly');
create type public.engagement_status as enum (
  'confirmed', 'in_progress', 'completion_submitted', 'completed', 'cancelled', 'under_review'
);

create table public.agreement_terms (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations (id) on delete cascade,
  version integer not null check (version >= 1),
  proposed_by_profile_id uuid not null references public.profiles (id) on delete cascade,
  scope text not null
    check (scope = btrim(scope) and char_length(scope) between 20 and 4000
           and scope !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]'),
  deliverables text
    check (deliverables is null
           or (deliverables = btrim(deliverables) and char_length(deliverables) between 1 and 2000
               and deliverables !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]')),
  price_type public.agreement_price_type not null,
  -- Fixed: the total. Hourly: the rate per hour. Whole rupiah.
  price_idr bigint not null check (price_idr > 0),
  estimated_hours integer check (estimated_hours is null or estimated_hours > 0),
  currency text not null default 'IDR' check (currency = 'IDR'),
  due_at timestamptz not null,
  delivery_mode public.gig_delivery_mode not null,
  -- Free text such as "Tunai setelah selesai". Not processed (PRD §10).
  payment_arrangement text
    check (payment_arrangement is null
           or (payment_arrangement = btrim(payment_arrangement)
               and char_length(payment_arrangement) between 1 and 500
               and payment_arrangement !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]')),
  client_confirmed_at timestamptz,
  worker_confirmed_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (invitation_id, version),
  check ((price_type = 'hourly') = (estimated_hours is not null))
);

create table public.engagements (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null unique references public.invitations (id) on delete restrict,
  gig_id uuid not null references public.gig_requests (id) on delete restrict,
  client_profile_id uuid not null references public.profiles (id) on delete restrict,
  worker_profile_id uuid not null references public.profiles (id) on delete restrict,
  -- Frozen copy of the confirmed terms (ENG-02).
  terms_id uuid not null references public.agreement_terms (id) on delete restrict,
  terms_version integer not null,
  scope text not null,
  deliverables text,
  price_type public.agreement_price_type not null,
  price_idr bigint not null check (price_idr > 0),
  estimated_hours integer,
  currency text not null default 'IDR' check (currency = 'IDR'),
  due_at timestamptz not null,
  delivery_mode public.gig_delivery_mode not null,
  payment_arrangement text,
  status public.engagement_status not null default 'confirmed',
  confirmed_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancel_reason text check (cancel_reason in ('blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (client_profile_id <> worker_profile_id),
  check ((status = 'cancelled') = (cancelled_at is not null))
);

-- One live engagement per gig.
create unique index engagements_one_live_per_gig
  on public.engagements (gig_id) where status <> 'cancelled';
create index engagements_client_idx on public.engagements (client_profile_id, status);
create index engagements_worker_idx on public.engagements (worker_profile_id, status);

-- Append-only status history (ARCHITECTURE §8.5).
create table public.engagement_events (
  id bigint generated always as identity primary key,
  engagement_id uuid not null references public.engagements (id) on delete cascade,
  from_status public.engagement_status,
  to_status public.engagement_status not null,
  actor_profile_id uuid references public.profiles (id) on delete set null,
  reason text,
  created_at timestamptz not null default clock_timestamp()
);

create index engagement_events_engagement_idx on public.engagement_events (engagement_id);

create trigger set_updated_at
  before update on public.engagements
  for each row execute function private.set_updated_at();

alter table public.agreement_terms enable row level security;
alter table public.engagements enable row level security;
alter table public.engagement_events enable row level security;
-- No API grants on any of the three: reads and writes go through the RPCs
-- below (blocked pairs and hidden gigs filtered; moderators in M18).

create function private.log_engagement_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.engagement_events (engagement_id, from_status, to_status, actor_profile_id)
    values (new.id, null, new.status, nullif(current_setting('qerjaan.engagement_actor', true), '')::uuid);
  elsif new.status is distinct from old.status then
    insert into public.engagement_events (engagement_id, from_status, to_status, actor_profile_id, reason)
    values (new.id, old.status, new.status,
            nullif(current_setting('qerjaan.engagement_actor', true), '')::uuid, new.cancel_reason);
  end if;
  return new;
end;
$$;

revoke all on function private.log_engagement_event() from public, anon, authenticated;

create trigger log_engagement_event
  after insert or update of status on public.engagements
  for each row execute function private.log_engagement_event();

-- OQ-24 (recommended): a block cancels the pair's active engagements.
create function private.cancel_engagements_on_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('qerjaan.engagement_actor', '', true);
  update public.engagements set status = 'cancelled', cancelled_at = now(), cancel_reason = 'blocked'
  where status not in ('completed', 'cancelled')
    and ((client_profile_id = new.blocker_profile_id and worker_profile_id = new.blocked_profile_id)
      or (client_profile_id = new.blocked_profile_id and worker_profile_id = new.blocker_profile_id));
  return new;
end;
$$;

revoke all on function private.cancel_engagements_on_block() from public, anon, authenticated;

create trigger cancel_engagements_on_block
  after insert on public.blocks
  for each row execute function private.cancel_engagements_on_block();

-- ---------------------------------------------------------------------------
-- OQ-6: an accepted invitation without agreed terms is abandoned after the
-- terms timeout (lazily, like expiry).
-- ---------------------------------------------------------------------------
create or replace function private.invitation_effective_status(p_inv public.invitations)
returns public.invitation_status
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_inv.status = 'pending' and p_inv.expires_at <= now() then 'expired'::public.invitation_status
    when p_inv.status = 'accepted'
         and p_inv.responded_at + make_interval(hours => private.config_int('terms_confirmation_timeout_hours')::integer) <= now()
      then 'abandoned'::public.invitation_status
    else p_inv.status end;
$$;

-- When the terms deadline ends (for the countdown in the UI).
create function private.terms_deadline(p_inv public.invitations)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_inv.status = 'accepted'
    then p_inv.responded_at + make_interval(hours => private.config_int('terms_confirmation_timeout_hours')::integer) end;
$$;

revoke all on function private.terms_deadline(public.invitations) from public, anon, authenticated;

create or replace function private.expire_stale_invitations(p_gig_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.invitations set status = 'expired'
  where gig_id = p_gig_id and status = 'pending' and expires_at <= now();
  update public.invitations set status = 'abandoned'
  where gig_id = p_gig_id and status = 'accepted'
    and responded_at + make_interval(hours => private.config_int('terms_confirmation_timeout_hours')::integer) <= now();
$$;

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
      and private.invitation_effective_status(i) in ('pending', 'accepted')
  );
$$;

-- ---------------------------------------------------------------------------
-- Terms
-- ---------------------------------------------------------------------------

-- Locks and returns the caller's live accepted invitation (as a participant)
-- and its open gig.
create function private.lock_agreement(p_invitation_id uuid, p_profile_id uuid)
returns public.invitations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gig_id uuid;
  v_inv public.invitations;
  v_gig public.gig_requests;
begin
  select i.gig_id into v_gig_id from public.invitations i
  where i.id = p_invitation_id and p_profile_id in (i.client_profile_id, i.worker_profile_id);
  if v_gig_id is null then
    raise exception 'INVITATION_NOT_FOUND' using errcode = 'P0002';
  end if;
  -- Gig before invitation: the same lock order as cancel and accept.
  select g.* into v_gig from public.gig_requests g where g.id = v_gig_id for update;
  select i.* into v_inv from public.invitations i where i.id = p_invitation_id for update;
  if private.is_blocked(v_inv.client_profile_id, v_inv.worker_profile_id) then
    raise exception 'INVITATION_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_inv.status = 'accepted' and private.invitation_effective_status(v_inv) = 'abandoned' then
    raise exception 'TERMS_EXPIRED' using errcode = 'QJ409';
  end if;
  if v_inv.status <> 'accepted' then
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;
  if v_gig.status <> 'open' or v_gig.is_hidden or private.gig_is_expired(v_gig) then
    raise exception 'GIG_NOT_OPEN' using errcode = 'QJ409';
  end if;
  if not exists (select 1 from public.profiles p
                 where p.id in (v_inv.client_profile_id, v_inv.worker_profile_id) and p.status = 'active'
                 having count(*) = 2) then
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;
  return v_inv;
end;
$$;

revoke all on function private.lock_agreement(uuid, uuid) from public, anon, authenticated;

-- Proposes a new version of the terms; it counts as the proposer's
-- confirmation. Returns the new version number.
create function public.propose_terms(
  p_invitation_id uuid,
  p_scope text,
  p_deliverables text,
  p_price_type public.agreement_price_type,
  p_price_idr bigint,
  p_estimated_hours integer,
  p_due_at timestamptz,
  p_payment_arrangement text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_inv public.invitations;
  v_gig public.gig_requests;
  v_scope text := btrim(p_scope);
  v_deliverables text := nullif(btrim(p_deliverables), '');
  v_payment text := nullif(btrim(p_payment_arrangement), '');
  v_forbidden text := '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]';
  v_version integer;
  v_is_client boolean;
begin
  perform private.check_rate_limit(
    'terms_write', v_profile.id::text,
    private.config_int('terms_writes_per_hour')::integer, interval '1 hour'
  );
  v_inv := private.lock_agreement(p_invitation_id, v_profile.id);
  select g.* into v_gig from public.gig_requests g where g.id = v_inv.gig_id;
  v_is_client := v_profile.id = v_inv.client_profile_id;

  if v_scope is null or char_length(v_scope) not between 20 and 4000 or v_scope ~ v_forbidden then
    raise exception 'INVALID_SCOPE' using errcode = '22023';
  end if;
  if v_deliverables is not null and (char_length(v_deliverables) > 2000 or v_deliverables ~ v_forbidden) then
    raise exception 'INVALID_DELIVERABLES' using errcode = '22023';
  end if;
  if p_price_type is null or p_price_idr is null
     or p_price_idr < private.config_int('gig_budget_min_idr')
     or p_price_idr > private.config_int('gig_budget_max_idr') then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;
  if (p_price_type = 'hourly') <> (p_estimated_hours is not null)
     or (p_estimated_hours is not null
         and (p_estimated_hours < 1 or p_estimated_hours > private.config_int('terms_max_estimated_hours'))) then
    raise exception 'INVALID_HOURS' using errcode = '22023';
  end if;
  if p_price_type = 'hourly'
     and p_price_idr * p_estimated_hours > private.config_int('gig_budget_max_idr') then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;
  -- A strict budget (OQ-16) also bounds the agreed (estimated) total.
  if v_gig.budget_is_strict and v_gig.budget_max_idr is not null
     and p_price_idr * coalesce(p_estimated_hours, 1) > v_gig.budget_max_idr then
    raise exception 'OVER_STRICT_BUDGET' using errcode = '22023';
  end if;
  if p_due_at is null or p_due_at <= now()
     or p_due_at > now() + make_interval(days => private.config_int('gig_max_schedule_days')::integer) then
    raise exception 'INVALID_DUE_DATE' using errcode = '22023';
  end if;
  if v_payment is not null and (char_length(v_payment) > 500 or v_payment ~ v_forbidden) then
    raise exception 'INVALID_PAYMENT_NOTE' using errcode = '22023';
  end if;

  select coalesce(max(t.version), 0) + 1 into v_version
  from public.agreement_terms t where t.invitation_id = v_inv.id;
  if v_version > private.config_int('terms_max_versions') then
    raise exception 'TERMS_LIMIT_REACHED' using errcode = '22023';
  end if;

  insert into public.agreement_terms (
    invitation_id, version, proposed_by_profile_id, scope, deliverables, price_type,
    price_idr, estimated_hours, due_at, delivery_mode, payment_arrangement,
    client_confirmed_at, worker_confirmed_at
  ) values (
    v_inv.id, v_version, v_profile.id, v_scope, v_deliverables, p_price_type,
    p_price_idr, p_estimated_hours, p_due_at, v_gig.delivery_mode, v_payment,
    case when v_is_client then now() end, case when not v_is_client then now() end
  );
  return v_version;
end;
$$;

revoke all on function public.propose_terms(uuid, text, text, public.agreement_price_type, bigint, integer, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.propose_terms(uuid, text, text, public.agreement_price_type, bigint, integer, timestamptz, text)
  to authenticated;

-- Confirms the named version, which must be the latest. When both parties
-- have confirmed it, creates the engagement in the same transaction (ENG-01),
-- marks the invitation converted and the gig filled (closing the gig's other
-- invitations, OQ-3). Returns the engagement id, or null if still waiting.
create function public.confirm_terms(p_invitation_id uuid, p_version integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_inv public.invitations;
  v_terms public.agreement_terms;
  v_is_client boolean;
  v_engagement uuid;
begin
  perform private.check_rate_limit(
    'terms_write', v_profile.id::text,
    private.config_int('terms_writes_per_hour')::integer, interval '1 hour'
  );
  v_inv := private.lock_agreement(p_invitation_id, v_profile.id);
  v_is_client := v_profile.id = v_inv.client_profile_id;

  select t.* into v_terms from public.agreement_terms t
  where t.invitation_id = v_inv.id
  order by t.version desc limit 1
  for update;
  -- The confirmation names what was read: anything newer means it changed.
  if v_terms.id is null or v_terms.version <> p_version then
    raise exception 'TERMS_OUTDATED' using errcode = 'QJ409';
  end if;
  if (v_is_client and v_terms.client_confirmed_at is not null)
     or (not v_is_client and v_terms.worker_confirmed_at is not null) then
    raise exception 'ALREADY_CONFIRMED' using errcode = 'QJ409';
  end if;
  if v_terms.due_at <= now() then
    raise exception 'INVALID_DUE_DATE' using errcode = '22023';
  end if;

  update public.agreement_terms set
    client_confirmed_at = case when v_is_client then now() else client_confirmed_at end,
    worker_confirmed_at = case when not v_is_client then now() else worker_confirmed_at end
  where id = v_terms.id
  returning * into v_terms;

  if v_terms.client_confirmed_at is null or v_terms.worker_confirmed_at is null then
    return null;
  end if;

  perform set_config('qerjaan.engagement_actor', v_profile.id::text, true);
  insert into public.engagements (
    invitation_id, gig_id, client_profile_id, worker_profile_id, terms_id, terms_version,
    scope, deliverables, price_type, price_idr, estimated_hours, due_at, delivery_mode,
    payment_arrangement
  ) values (
    v_inv.id, v_inv.gig_id, v_inv.client_profile_id, v_inv.worker_profile_id, v_terms.id, v_terms.version,
    v_terms.scope, v_terms.deliverables, v_terms.price_type, v_terms.price_idr, v_terms.estimated_hours,
    v_terms.due_at, v_terms.delivery_mode, v_terms.payment_arrangement
  )
  returning id into v_engagement;

  perform set_config('qerjaan.invitation_actor', v_profile.id::text, true);
  update public.invitations set status = 'converted' where id = v_inv.id;
  -- Filling the gig closes its other open invitations (trigger, OQ-3).
  update public.gig_requests set status = 'filled', closed_at = now() where id = v_inv.gig_id;
  return v_engagement;
end;
$$;

revoke all on function public.confirm_terms(uuid, integer) from public, anon, authenticated;
grant execute on function public.confirm_terms(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Reads (participants only; blocked pairs left out)
-- ---------------------------------------------------------------------------

-- The agreement for one invitation: its state, the gig basics and every
-- terms version (newest first).
create function public.get_agreement(p_invitation_id uuid)
returns table (
  invitation_id uuid,
  invitation_status public.invitation_status,
  terms_deadline timestamptz,
  my_role text,
  other_profile_id uuid,
  other_display_name text,
  gig_id uuid,
  gig_title text,
  gig_description text,
  gig_deliverables text,
  gig_delivery_mode public.gig_delivery_mode,
  gig_budget_type public.gig_budget_type,
  gig_budget_min_idr bigint,
  gig_budget_max_idr bigint,
  gig_schedule_type public.gig_schedule_type,
  gig_starts_at timestamptz,
  gig_ends_at timestamptz,
  gig_deadline_at timestamptz,
  proposed_price_idr bigint,
  engagement_id uuid,
  terms jsonb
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
  select i.id, private.invitation_effective_status(i), private.terms_deadline(i),
         case when i.client_profile_id = v_profile_id then 'client' else 'worker' end,
         o.id, case when o.status = 'active' then o.display_name end,
         g.id, g.title, g.description, g.deliverables, g.delivery_mode,
         g.budget_type, g.budget_min_idr, g.budget_max_idr,
         g.schedule_type, g.starts_at, g.ends_at, g.deadline_at,
         i.proposed_price_idr,
         (select e.id from public.engagements e where e.invitation_id = i.id),
         coalesce((
           select jsonb_agg(jsonb_build_object(
             'version', t.version,
             'proposed_by_me', t.proposed_by_profile_id = v_profile_id,
             'scope', t.scope, 'deliverables', t.deliverables,
             'price_type', t.price_type, 'price_idr', t.price_idr,
             'estimated_hours', t.estimated_hours, 'due_at', t.due_at,
             'delivery_mode', t.delivery_mode, 'payment_arrangement', t.payment_arrangement,
             'client_confirmed', t.client_confirmed_at is not null,
             'worker_confirmed', t.worker_confirmed_at is not null,
             'created_at', t.created_at
           ) order by t.version desc)
           from public.agreement_terms t where t.invitation_id = i.id), '[]'::jsonb)
  from public.invitations i
  join public.gig_requests g on g.id = i.gig_id
  join public.profiles o on o.id = case when i.client_profile_id = v_profile_id
                                         then i.worker_profile_id else i.client_profile_id end
  where i.id = p_invitation_id
    and v_profile_id in (i.client_profile_id, i.worker_profile_id)
    and not private.is_blocked(i.client_profile_id, i.worker_profile_id)
    and (i.client_profile_id = v_profile_id or not g.is_hidden);
end;
$$;

revoke all on function public.get_agreement(uuid) from public, anon, authenticated;
grant execute on function public.get_agreement(uuid) to authenticated;

-- The caller's engagements (both roles), or one of them, with the frozen
-- terms. The task address is included for in-person work (both parties).
create function public.get_my_engagements(p_engagement_id uuid default null)
returns table (
  id uuid,
  invitation_id uuid,
  gig_id uuid,
  gig_title text,
  my_role text,
  other_profile_id uuid,
  other_display_name text,
  other_avatar_path text,
  status public.engagement_status,
  scope text,
  deliverables text,
  price_type public.agreement_price_type,
  price_idr bigint,
  estimated_hours integer,
  due_at timestamptz,
  delivery_mode public.gig_delivery_mode,
  payment_arrangement text,
  area_label text,
  area_name text,
  address_text text,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text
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
  select e.id, e.invitation_id, g.id, g.title,
         case when e.client_profile_id = v_profile_id then 'client' else 'worker' end,
         o.id,
         case when o.status = 'active' then o.display_name end,
         case when o.status = 'active' then o.avatar_path end,
         e.status, e.scope, e.deliverables, e.price_type, e.price_idr, e.estimated_hours,
         e.due_at, e.delivery_mode, e.payment_arrangement,
         g.area_label,
         -- The exact place only while the engagement is live, the gig is not
         -- moderation-hidden and the other person is active (security review).
         case when e.status not in ('cancelled', 'completed') and not g.is_hidden and o.status = 'active'
              then sa.name end,
         case when e.status not in ('cancelled', 'completed') and not g.is_hidden and o.status = 'active'
              then gl.address_text end,
         e.confirmed_at, e.cancelled_at, e.cancel_reason
  from public.engagements e
  join public.gig_requests g on g.id = e.gig_id
  join public.profiles o on o.id = case when e.client_profile_id = v_profile_id
                                         then e.worker_profile_id else e.client_profile_id end
  left join public.gig_locations gl on gl.gig_id = g.id
  left join public.service_areas sa on sa.id = gl.service_area_id
  where v_profile_id in (e.client_profile_id, e.worker_profile_id)
    and (p_engagement_id is null or e.id = p_engagement_id)
    and not private.is_blocked(e.client_profile_id, e.worker_profile_id)
  order by e.created_at desc, e.id;
end;
$$;

revoke all on function public.get_my_engagements(uuid) from public, anon, authenticated;
grant execute on function public.get_my_engagements(uuid) to authenticated;

-- M11's get_invitation, now releasing the place only while the accepted
-- invitation is within its terms deadline (or converted).
create or replace function public.get_invitation(p_invitation_id uuid)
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
           private.gig_is_expired(g) as g_expired,
           private.invitation_effective_status(i) as eff_status
    from public.invitations i
    join public.gig_requests g on g.id = i.gig_id
    where i.id = p_invitation_id and i.worker_profile_id = v_profile_id
  ),
  released as (
    select inv.*,
           ((inv.status = 'converted' and exists (
               select 1 from public.engagements e
               where e.invitation_id = inv.id and e.status not in ('cancelled', 'completed')))
            or (inv.eff_status = 'accepted' and inv.g_status = 'open' and not inv.g_expired)) as show_place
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

-- Fix (found in M13): under a strict budget, workers with no listing were
-- excluded because the comparison with a missing price was null. OQ-16 says
-- only a comparable price above the maximum excludes.
create or replace function private.eligible_workers(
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
    -- coalesce: a worker without a listing has no price (null), which must
    -- not exclude them (M13 fix: null made the whole filter null).
    select pr.* from priced pr
    where not coalesce(p_gig.budget_is_strict
                       and pr.l_type in ('fixed', 'starting')
                       and pr.l_price > p_gig.budget_max_idr, false)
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
