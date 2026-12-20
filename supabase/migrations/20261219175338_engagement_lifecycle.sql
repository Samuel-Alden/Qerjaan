-- M14 (ENG-03, ENG-08): engagement lifecycle.
--
-- Approved earlier: OQ-7 the client can request changes after completion is
-- submitted; no auto-complete. PRD-8: after a cancellation the client chooses
-- to reopen the gig or close it.
--
-- Recommended overnight by engineering, pending product-owner confirmation
-- (DECISIONS M14-LIFECYCLE):
-- * Either party marks the work started; only the worker submits completion;
--   only the client confirms completion or requests changes; either party
--   cancels before completion, with a structured reason (ENG-08) and an
--   optional note.
-- * Cancellation reasons: schedule_conflict, price_disagreement, no_show,
--   other_party_request, safety, other (plus 'blocked' for the system, M13).
-- * Reopening needs the gig's date not to have passed.
-- * The chat stays open after completion and closes when the engagement is
--   cancelled.
-- * under_review (reports) arrives with moderation (M18).
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE,
--   QJ409 INVALID_TRANSITION / GIG_EXPIRED, QJ429 RATE_LIMITED,
--   P0002 ENGAGEMENT_NOT_FOUND / GIG_NOT_FOUND,
--   22023 INVALID_ACTION / INVALID_CANCEL_REASON / INVALID_NOTE

insert into public.app_config (key, value, description) values
  ('engagement_writes_per_hour', '60',
   'Engagement status changes per profile per hour (M14).');

alter table public.engagements drop constraint engagements_cancel_reason_check;
alter table public.engagements
  add column started_at timestamptz,
  add column completion_submitted_at timestamptz,
  add column completed_at timestamptz,
  add column cancelled_by_profile_id uuid references public.profiles (id) on delete set null,
  add column cancel_note text
    check (cancel_note is null
           or (cancel_note = btrim(cancel_note) and char_length(cancel_note) between 1 and 500
               and cancel_note !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]')),
  add constraint engagements_cancel_reason_check
    check (cancel_reason in ('schedule_conflict', 'price_disagreement', 'no_show',
                             'other_party_request', 'safety', 'other', 'blocked')),
  add constraint engagements_cancel_fields_check
    check (status = 'cancelled' or (cancel_reason is null and cancel_note is null
                                    and cancelled_by_profile_id is null)),
  add constraint engagements_completed_check
    check ((status = 'completed') = (completed_at is not null));

-- The cancel reason travels into the event log (the note stays on the engagement).
create or replace function private.log_engagement_event()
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
            nullif(current_setting('qerjaan.engagement_actor', true), '')::uuid,
            case when new.status = 'cancelled' then new.cancel_reason
                 when new.status = 'in_progress' and old.status = 'completion_submitted' then 'changes_requested'
            end);
  end if;
  return new;
end;
$$;

-- The transition table: (from, action, to, who). The TypeScript copy in
-- src/modules/engagements/domain/transitions.ts must match (parity tests).
create function private.engagement_transitions()
returns table (from_status public.engagement_status, action text,
               to_status public.engagement_status, actor text)
language sql
immutable
set search_path = ''
as $$
  values
    ('confirmed'::public.engagement_status, 'start', 'in_progress'::public.engagement_status, 'either'),
    ('confirmed', 'cancel', 'cancelled', 'either'),
    ('in_progress', 'submit_completion', 'completion_submitted', 'worker'),
    ('in_progress', 'cancel', 'cancelled', 'either'),
    ('completion_submitted', 'confirm_completion', 'completed', 'client'),
    ('completion_submitted', 'request_changes', 'in_progress', 'client');
$$;

revoke all on function private.engagement_transitions() from public, anon, authenticated;

create function public.transition_engagement(
  p_engagement_id uuid,
  p_action text,
  p_cancel_reason text default null,
  p_cancel_note text default null
)
returns public.engagement_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_eng public.engagements;
  v_role text;
  v_to public.engagement_status;
  v_actor text;
  v_note text;
begin
  -- Bound the input before any processing (security review).
  if char_length(p_cancel_note) > 2000 then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;
  v_note := nullif(btrim(p_cancel_note), '');
  if p_action is null or p_action not in
     ('start', 'submit_completion', 'confirm_completion', 'request_changes', 'cancel') then
    raise exception 'INVALID_ACTION' using errcode = '22023';
  end if;
  perform private.check_rate_limit(
    'engagement_write', v_profile.id::text,
    private.config_int('engagement_writes_per_hour')::integer, interval '1 hour'
  );
  select e.* into v_eng from public.engagements e
  where e.id = p_engagement_id and v_profile.id in (e.client_profile_id, e.worker_profile_id)
  for update;
  if v_eng.id is null or private.is_blocked(v_eng.client_profile_id, v_eng.worker_profile_id) then
    raise exception 'ENGAGEMENT_NOT_FOUND' using errcode = 'P0002';
  end if;
  v_role := case when v_profile.id = v_eng.client_profile_id then 'client' else 'worker' end;

  select t.to_status, t.actor into v_to, v_actor
  from private.engagement_transitions() t
  where t.from_status = v_eng.status and t.action = p_action;
  if v_to is null or (v_actor <> 'either' and v_actor <> v_role) then
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;

  if p_action = 'cancel' then
    if p_cancel_reason is null or p_cancel_reason not in
       ('schedule_conflict', 'price_disagreement', 'no_show', 'other_party_request', 'safety', 'other') then
      raise exception 'INVALID_CANCEL_REASON' using errcode = '22023';
    end if;
    if v_note is not null and (char_length(v_note) > 500
        or v_note ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]') then
      raise exception 'INVALID_NOTE' using errcode = '22023';
    end if;
  elsif p_cancel_reason is not null or v_note is not null then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;

  perform set_config('qerjaan.engagement_actor', v_profile.id::text, true);
  update public.engagements set
    status = v_to,
    started_at = case when p_action = 'start' then now() else started_at end,
    completion_submitted_at = case when p_action = 'submit_completion' then now()
                                   when p_action = 'request_changes' then null
                                   else completion_submitted_at end,
    completed_at = case when p_action = 'confirm_completion' then now() else completed_at end,
    cancelled_at = case when p_action = 'cancel' then now() else cancelled_at end,
    cancel_reason = case when p_action = 'cancel' then p_cancel_reason else cancel_reason end,
    cancel_note = case when p_action = 'cancel' then v_note else cancel_note end,
    cancelled_by_profile_id = case when p_action = 'cancel' then v_profile.id else cancelled_by_profile_id end
  where id = v_eng.id;
  return v_to;
end;
$$;

revoke all on function public.transition_engagement(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.transition_engagement(uuid, text, text, text) to authenticated;

-- PRD-8: after the gig's engagement was cancelled, the client reopens the
-- gig (if its date has not passed) or closes it.
create function public.resolve_cancelled_gig(p_gig_id uuid, p_reopen boolean)
returns public.gig_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_client_profile();
  v_gig public.gig_requests;
begin
  if p_reopen is null then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  perform private.check_gig_write_rate(v_profile.id);
  select g.* into v_gig from public.gig_requests g
  where g.id = p_gig_id and g.client_profile_id = v_profile.id
  for update;
  if v_gig.id is null then
    raise exception 'GIG_NOT_FOUND' using errcode = 'P0002';
  end if;
  -- Only a filled gig whose engagements are all cancelled.
  if v_gig.status <> 'filled'
     or exists (select 1 from public.engagements e
                where e.gig_id = v_gig.id and e.status <> 'cancelled') then
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;
  if p_reopen then
    -- The lazy expiry rules apply as for any open gig.
    if (case v_gig.schedule_type
          when 'at' then v_gig.starts_at <= now()
          when 'window' then v_gig.ends_at <= now()
          when 'deadline' then v_gig.deadline_at <= now()
          else false end) then
      raise exception 'GIG_EXPIRED' using errcode = 'QJ409';
    end if;
    if (select count(*) from public.gig_requests g
        where g.client_profile_id = v_profile.id and g.status = 'open'
          and not private.gig_is_expired(g))
       >= private.config_int('gig_max_open_per_client') then
      raise exception 'GIG_LIMIT_REACHED' using errcode = '22023';
    end if;
    -- Undated gigs get a fresh 30-day window from now (OQ-12); dated gigs keep
    -- their original publish time (no ranking boost from cancel/reopen loops).
    update public.gig_requests set
      status = 'open', closed_at = null,
      published_at = case when schedule_type = 'flexible' then now() else published_at end
    where id = v_gig.id;
    return 'open';
  end if;
  update public.gig_requests set status = 'cancelled', closed_at = now() where id = v_gig.id;
  return 'cancelled';
end;
$$;

revoke all on function public.resolve_cancelled_gig(uuid, boolean) from public, anon, authenticated;
grant execute on function public.resolve_cancelled_gig(uuid, boolean) to authenticated;

-- The chat stays open after completion; it closes when the engagement is
-- cancelled.
create or replace function private.conversation_is_open(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversations c
    join public.invitations i on i.id = c.invitation_id
    join public.gig_requests g on g.id = i.gig_id
    where c.id = p_conversation_id
      and not g.is_hidden
      and (private.invitation_effective_status(i) in ('pending', 'accepted')
           or (i.status = 'converted' and exists (
                 select 1 from public.engagements e
                 where e.invitation_id = i.id and e.status <> 'cancelled')))
  );
$$;

-- The engagement read gains the lifecycle fields (new columns: drop and recreate).
drop function public.get_my_engagements(uuid);
create function public.get_my_engagements(p_engagement_id uuid default null)
returns table (
  id uuid,
  invitation_id uuid,
  gig_id uuid,
  gig_title text,
  gig_status public.gig_status,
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
  started_at timestamptz,
  completion_submitted_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  cancel_note text,
  cancelled_by_me boolean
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
  select e.id, e.invitation_id, g.id, g.title, g.status,
         case when e.client_profile_id = v_profile_id then 'client' else 'worker' end,
         o.id,
         case when o.status = 'active' then o.display_name end,
         case when o.status = 'active' then o.avatar_path end,
         e.status, e.scope, e.deliverables, e.price_type, e.price_idr, e.estimated_hours,
         e.due_at, e.delivery_mode, e.payment_arrangement,
         g.area_label,
         -- The exact place only while the engagement is live, the gig is not
         -- moderation-hidden and the other person is active (M13 review).
         case when e.status not in ('cancelled', 'completed') and not g.is_hidden and o.status = 'active'
              then sa.name end,
         case when e.status not in ('cancelled', 'completed') and not g.is_hidden and o.status = 'active'
              then gl.address_text end,
         e.confirmed_at, e.started_at, e.completion_submitted_at, e.completed_at,
         -- A block shows as a neutral system cancellation: after an unblock it
         -- must not reveal who blocked whom (security review).
         e.cancelled_at,
         case when e.cancel_reason = 'blocked' then 'system' else e.cancel_reason end,
         e.cancel_note,
         e.cancelled_by_profile_id = v_profile_id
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

-- The status timeline of one engagement (both parties). Actors are shown as
-- a role (client / worker / system), not as profile ids.
create function public.get_engagement_timeline(p_engagement_id uuid)
returns table (
  from_status public.engagement_status,
  to_status public.engagement_status,
  actor_role text,
  reason text,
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
  select ev.from_status, ev.to_status,
         case when ev.actor_profile_id is null then 'system'
              when ev.actor_profile_id = e.client_profile_id then 'client'
              when ev.actor_profile_id = e.worker_profile_id then 'worker'
              else 'system' end,
         case when ev.reason = 'blocked' then 'system' else ev.reason end, ev.created_at
  from public.engagement_events ev
  join public.engagements e on e.id = ev.engagement_id
  where ev.engagement_id = p_engagement_id
    and v_profile_id in (e.client_profile_id, e.worker_profile_id)
    and not private.is_blocked(e.client_profile_id, e.worker_profile_id)
  order by ev.created_at, ev.id;
end;
$$;

revoke all on function public.get_engagement_timeline(uuid) from public, anon, authenticated;
grant execute on function public.get_engagement_timeline(uuid) to authenticated;

-- M14 (security review): the re-invite cooldown also applies after a
-- cancelled engagement with the same worker on the same gig.
create or replace function public.create_invitation(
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
  ) or exists (
    -- M14: also after an engagement with this worker on this gig was cancelled.
    select 1 from public.engagements e
    where e.gig_id = v_gig.id and e.worker_profile_id = p_worker_profile_id
      and e.status = 'cancelled'
      and e.cancelled_at > now() - make_interval(hours => private.config_int('invitation_cooldown_hours')::integer)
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
