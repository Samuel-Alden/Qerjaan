-- M18 part B (MOD-03, MOD-04, MOD-05, OQ-8, OQ-20): the moderation queue,
-- moderator actions, the append-only audit log and moderation notices.
--
-- Every moderation function requires a staff member in a two-factor session
-- (private.is_moderator(), OQ-22) and writes a moderation_actions row in the
-- same transaction. Users never read the audit log or reports of others.

alter type public.notification_type add value if not exists 'engagement_review_resolved';

create type public.moderation_action_type as enum (
  'note', 'report_status', 'hide', 'unhide', 'suspend', 'reinstate',
  'engagement_resolve', 'conversation_read'
);

create type public.moderation_notice_type as enum (
  'report_reviewed', 'content_hidden', 'content_restored', 'account_suspended', 'account_reinstated'
);

-- New system reasons.
alter table public.invitations drop constraint invitations_closed_reason_check;
alter table public.invitations add constraint invitations_closed_reason_check
  check (closed_reason in ('gig_closed', 'blocked', 'moderation', 'suspended'));
alter table public.engagements drop constraint engagements_cancel_reason_check;
alter table public.engagements add constraint engagements_cancel_reason_check
  check (cancel_reason in ('schedule_conflict', 'price_disagreement', 'no_show', 'other_party_request',
                           'safety', 'other', 'blocked', 'moderation'));

alter table public.reports add column assigned_to uuid references auth.users (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Audit log (MOD-05): append-only.
-- ---------------------------------------------------------------------------
create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  -- Plain ids, no foreign keys: append-only rows must outlive deleted
  -- accounts, reports and content (security review).
  actor_user_id uuid not null,
  action public.moderation_action_type not null,
  report_id uuid,
  target_type public.report_target_type,
  target_id uuid,
  target_profile_id uuid,
  reason text not null check (
    reason = btrim(reason) and char_length(reason) between 1 and 2000 and reason ~ '\S'
    and reason !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]'
  ),
  detail jsonb not null default '{}',
  created_at timestamptz not null default clock_timestamp()
);

create index moderation_actions_report_idx on public.moderation_actions (report_id, created_at);
create index moderation_actions_target_profile_idx on public.moderation_actions (target_profile_id, created_at);

alter table public.moderation_actions enable row level security;
revoke all on public.moderation_actions from public, anon, authenticated;

create function private.moderation_actions_append_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'AUDIT_LOG_APPEND_ONLY' using errcode = '42501';
end;
$$;

revoke all on function private.moderation_actions_append_only() from public, anon, authenticated;

create trigger moderation_actions_append_only
  before update or delete on public.moderation_actions
  for each row execute function private.moderation_actions_append_only();
create trigger moderation_actions_no_truncate
  before truncate on public.moderation_actions
  for each statement execute function private.moderation_actions_append_only();

-- ---------------------------------------------------------------------------
-- Moderation notices: what users hear about moderation (no reporter, no
-- moderator, no detail beyond the policy category).
-- ---------------------------------------------------------------------------
create table public.moderation_notices (
  id uuid primary key default gen_random_uuid(),
  recipient_profile_id uuid not null references public.profiles (id) on delete cascade,
  type public.moderation_notice_type not null,
  target_type public.report_target_type,
  category public.report_category,
  read_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);

create index moderation_notices_recipient_idx on public.moderation_notices (recipient_profile_id, created_at desc);

alter table public.moderation_notices enable row level security;
revoke all on public.moderation_notices from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function private.require_moderator()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_moderator() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end;
$$;

revoke all on function private.require_moderator() from public, anon, authenticated;

-- Moderators do not act on reports or content about themselves.
create function private.refuse_own(p_profile uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_profile is not null and exists (
    select 1 from public.profiles p where p.id = p_profile and p.owner_user_id = auth.uid()
  ) then
    raise exception 'OWN_CASE' using errcode = '42501';
  end if;
end;
$$;

revoke all on function private.refuse_own(uuid) from public, anon, authenticated;

create function private.clean_reason(p_reason text)
returns text
language plpgsql
immutable
security definer
set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_reason, ''));
begin
  if v = '' or char_length(v) > 2000
     or v ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]' then
    raise exception 'INVALID_REASON' using errcode = '22023';
  end if;
  return v;
end;
$$;

revoke all on function private.clean_reason(text) from public, anon, authenticated;

create function private.log_moderation(
  p_action public.moderation_action_type,
  p_reason text,
  p_report uuid,
  p_target_type public.report_target_type,
  p_target_id uuid,
  p_target_profile uuid,
  p_detail jsonb default '{}'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.moderation_actions (actor_user_id, action, reason, report_id, target_type, target_id,
                                         target_profile_id, detail)
  values (auth.uid(), p_action, p_reason, p_report, p_target_type, p_target_id, p_target_profile,
          coalesce(p_detail, '{}'));
end;
$$;

revoke all on function private.log_moderation(public.moderation_action_type, text, uuid, public.report_target_type,
  uuid, uuid, jsonb) from public, anon, authenticated;

create function private.notice(
  p_recipient uuid,
  p_type public.moderation_notice_type,
  p_target_type public.report_target_type default null,
  p_category public.report_category default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_recipient is not null then
    insert into public.moderation_notices (recipient_profile_id, type, target_type, category)
    values (p_recipient, p_type, p_target_type, p_category);
  end if;
end;
$$;

revoke all on function private.notice(uuid, public.moderation_notice_type, public.report_target_type,
  public.report_category) from public, anon, authenticated;

-- Checks that a report id (optional) concerns this target or one of these
-- profiles, so an action is never filed under an unrelated report.
create function private.check_report(p_report uuid, p_target uuid, p_profiles uuid[])
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_report is not null and not exists (
    select 1 from public.reports r
    where r.id = p_report and (r.target_id = p_target or r.target_profile_id = any (p_profiles))
  ) then
    raise exception 'REPORT_NOT_FOUND' using errcode = 'P0002';
  end if;
  return p_report;
end;
$$;

revoke all on function private.check_report(uuid, uuid, uuid[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Queue (MOD-03)
-- ---------------------------------------------------------------------------
create function public.mod_list_reports(
  p_status public.report_status default null,
  p_limit integer default 50
)
returns table (
  id uuid,
  target_type public.report_target_type,
  target_id uuid,
  target_profile_id uuid,
  target_display_name text,
  category public.report_category,
  status public.report_status,
  has_description boolean,
  assigned_to_me boolean,
  open_on_target integer,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_moderator();
  return query
  select r.id, r.target_type, r.target_id, r.target_profile_id, p.display_name, r.category, r.status,
         r.description is not null, r.assigned_to = auth.uid(),
         (select count(*)::integer from public.reports o
          where o.target_type = r.target_type and o.target_id = r.target_id and o.status in ('open', 'in_review')),
         r.created_at
  from public.reports r
  left join public.profiles p on p.id = r.target_profile_id
  where (p_status is null and r.status in ('open', 'in_review')) or r.status = p_status
  -- Safety first, then oldest first.
  order by (r.category in ('safety', 'payment_dispute')) desc, r.created_at, r.id
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

revoke all on function public.mod_list_reports(public.report_status, integer) from public, anon, authenticated;
grant execute on function public.mod_list_reports(public.report_status, integer) to authenticated;

-- One report with what a moderator needs to decide (MOD-03): the report, the
-- snapshot, the current state of the target, the target owner's history and
-- the audit trail. Reading a conversation is separate and logged (OQ-20).
create function public.mod_get_report(p_report uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.reports;
  v_state jsonb := '{}';
  v_owner public.profiles;
begin
  perform private.require_moderator();
  select * into v from public.reports where id = p_report;
  if not found then
    raise exception 'REPORT_NOT_FOUND' using errcode = 'P0002';
  end if;
  select * into v_owner from public.profiles where id = v.target_profile_id;

  case v.target_type
    when 'listing' then
      select jsonb_build_object('exists', true, 'is_hidden', l.is_hidden, 'status', l.status, 'title', l.title)
      into v_state from public.service_listings l where l.id = v.target_id;
    when 'gig' then
      select jsonb_build_object('exists', true, 'is_hidden', g.is_hidden, 'status', g.status, 'title', g.title)
      into v_state from public.gig_requests g where g.id = v.target_id;
    when 'message' then
      select jsonb_build_object('exists', true, 'is_hidden', m.is_hidden, 'conversation_id', m.conversation_id)
      into v_state from public.messages m where m.id = v.target_id;
    when 'review' then
      select jsonb_build_object('exists', true, 'is_hidden', r.is_hidden, 'rating', r.rating)
      into v_state from public.reviews r where r.id = v.target_id;
    when 'engagement' then
      select jsonb_build_object('exists', true, 'status', e.status, 'status_before_review', e.status_before_review,
                                'client_profile_id', e.client_profile_id, 'worker_profile_id', e.worker_profile_id)
      into v_state from public.engagements e where e.id = v.target_id;
    when 'profile' then
      v_state := jsonb_build_object('exists', v_owner.id is not null);
  end case;

  return jsonb_build_object(
    'id', v.id,
    'target_type', v.target_type,
    'target_id', v.target_id,
    'category', v.category,
    'status', v.status,
    'description', v.description,
    'snapshot', v.snapshot,
    'created_at', v.created_at,
    'resolved_at', v.resolved_at,
    'assigned_to_me', v.assigned_to = auth.uid(),
    'reporter', (select jsonb_build_object('id', p.id, 'display_name', p.display_name)
                 from public.profiles p where p.id = v.reporter_profile_id),
    'target_profile', case when v_owner.id is null then null else jsonb_build_object(
      'id', v_owner.id, 'display_name', v_owner.display_name, 'status', v_owner.status,
      'is_staff', exists (select 1 from public.staff_roles s where s.user_id = v_owner.owner_user_id),
      'reports_total', (select count(*) from public.reports o where o.target_profile_id = v_owner.id),
      'reports_actioned', (select count(*) from public.reports o
                           where o.target_profile_id = v_owner.id and o.status = 'actioned')
    ) end,
    'target_state', coalesce(v_state, jsonb_build_object('exists', false)),
    -- Engagements of the target owner frozen under review (e.g. by a
    -- suspension), so a moderator can always resolve them.
    'frozen_engagements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'status_before_review', e.status_before_review,
        'other_display_name', o.display_name) order by e.updated_at)
      from public.engagements e
      join public.profiles o on o.id = case when e.client_profile_id = v.target_profile_id
                                             then e.worker_profile_id else e.client_profile_id end
      where e.status = 'under_review' and v.target_profile_id in (e.client_profile_id, e.worker_profile_id)
        and not (v.target_type = 'engagement' and e.id = v.target_id)
    ), '[]'::jsonb),
    'actions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'action', a.action, 'reason', a.reason, 'detail', a.detail, 'created_at', a.created_at,
        'report_id', a.report_id, 'by_me', a.actor_user_id = auth.uid()) order by a.created_at desc)
      from public.moderation_actions a
      where a.report_id = v.id or (v.target_profile_id is not null and a.target_profile_id = v.target_profile_id)
         or (a.target_type = 'engagement' and v.target_profile_id is not null and exists (
               select 1 from public.engagements e where e.id = a.target_id
                 and v.target_profile_id in (e.client_profile_id, e.worker_profile_id)))
         or (a.target_type = v.target_type and a.target_id = v.target_id)
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.mod_get_report(uuid) from public, anon, authenticated;
grant execute on function public.mod_get_report(uuid) to authenticated;

-- Moves a report: open → in_review (assigned to the caller) → actioned or
-- dismissed. Closing tells the reporter it was reviewed, nothing more.
create function public.mod_update_report(
  p_report uuid,
  p_status public.report_status,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.reports;
  v_reason text;
begin
  perform private.require_moderator();
  v_reason := private.clean_reason(p_reason);
  select * into v from public.reports where id = p_report for update;
  if not found then
    raise exception 'REPORT_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform private.refuse_own(v.target_profile_id);
  if not ((v.status = 'open' and p_status in ('in_review', 'actioned', 'dismissed'))
          or (v.status = 'in_review' and p_status in ('open', 'actioned', 'dismissed'))) then
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;
  update public.reports set
    status = p_status,
    assigned_to = case when p_status = 'open' then null else auth.uid() end,
    resolved_at = case when p_status in ('actioned', 'dismissed') then now() end
  where id = v.id;
  perform private.log_moderation('report_status', v_reason, v.id, v.target_type, v.target_id,
    v.target_profile_id, jsonb_build_object('from', v.status, 'to', p_status));
  if p_status in ('actioned', 'dismissed') then
    perform private.notice(v.reporter_profile_id, 'report_reviewed', v.target_type);
  end if;
end;
$$;

revoke all on function public.mod_update_report(uuid, public.report_status, text) from public, anon, authenticated;
grant execute on function public.mod_update_report(uuid, public.report_status, text) to authenticated;

create function public.mod_add_note(p_report uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.reports;
begin
  perform private.require_moderator();
  select * into v from public.reports where id = p_report;
  if not found then
    raise exception 'REPORT_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform private.log_moderation('note', private.clean_reason(p_note), v.id, v.target_type, v.target_id,
    v.target_profile_id);
end;
$$;

revoke all on function public.mod_add_note(uuid, text) from public, anon, authenticated;
grant execute on function public.mod_add_note(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Actions (MOD-04). Each is reversible and logged (PRD §9.4).
-- ---------------------------------------------------------------------------

-- Hides or unhides a listing, gig, message or review. Hiding a gig also
-- closes its open invitations and cancels its automatic run.
create function public.mod_set_hidden(
  p_target_type public.report_target_type,
  p_target_id uuid,
  p_hidden boolean,
  p_reason text,
  p_category public.report_category,
  p_report uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_owner uuid;
  v_was boolean;
begin
  perform private.require_moderator();
  v_reason := private.clean_reason(p_reason);
  if p_hidden is null or p_category is null then
    raise exception 'INVALID_INPUT' using errcode = '22023';
  end if;

  case p_target_type
    when 'listing' then
      select owner_profile_id, is_hidden into v_owner, v_was from public.service_listings
      where id = p_target_id for update;
      if found then update public.service_listings set is_hidden = p_hidden where id = p_target_id; end if;
    when 'gig' then
      select client_profile_id, is_hidden into v_owner, v_was from public.gig_requests
      where id = p_target_id for update;
      if found then
        update public.gig_requests set is_hidden = p_hidden where id = p_target_id;
        if p_hidden then
          perform set_config('qerjaan.invitation_actor', '', true);
          update public.invitations set status = 'closed', closed_reason = 'moderation'
          where gig_id = p_target_id and status in ('pending', 'accepted');
          update public.match_runs set status = 'cancelled', ended_at = now()
          where gig_id = p_target_id and status in ('running', 'awaiting_terms', 'paused');
          update public.gig_requests set matching_mode = 'manual' where id = p_target_id;
        end if;
      end if;
    when 'message' then
      select sender_profile_id, is_hidden into v_owner, v_was from public.messages
      where id = p_target_id for update;
      if found then update public.messages set is_hidden = p_hidden where id = p_target_id; end if;
    when 'review' then
      select reviewer_profile_id, is_hidden into v_owner, v_was from public.reviews
      where id = p_target_id for update;
      if found then update public.reviews set is_hidden = p_hidden where id = p_target_id; end if;
    else
      raise exception 'NOT_HIDEABLE' using errcode = '22023';
  end case;
  if v_owner is null then
    raise exception 'TARGET_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform private.refuse_own(v_owner);
  perform private.check_report(p_report, p_target_id, array[v_owner]);
  if v_was = p_hidden then
    raise exception 'NO_CHANGE' using errcode = 'QJ409';
  end if;

  perform private.log_moderation(case when p_hidden then 'hide' else 'unhide' end::public.moderation_action_type,
    v_reason, p_report, p_target_type, p_target_id, v_owner, jsonb_build_object('category', p_category));
  perform private.notice(v_owner,
    case when p_hidden then 'content_hidden' else 'content_restored' end::public.moderation_notice_type,
    p_target_type, p_category);
end;
$$;

revoke all on function public.mod_set_hidden(public.report_target_type, uuid, boolean, text, public.report_category,
  uuid) from public, anon, authenticated;
grant execute on function public.mod_set_hidden(public.report_target_type, uuid, boolean, text, public.report_category,
  uuid) to authenticated;

-- Suspends or reinstates an account. Suspension closes and freezes (approved
-- 2026-12-20): listings and gigs disappear (suspended profiles are invisible),
-- open invitations close, automatic runs cancel, and active engagements move
-- to under review. Reinstating leaves frozen engagements for a moderator.
create function public.mod_set_suspended(
  p_profile uuid,
  p_suspended boolean,
  p_reason text,
  p_category public.report_category,
  p_report uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v public.profiles;
  e public.engagements;
  v_frozen integer := 0;
begin
  perform private.require_moderator();
  v_reason := private.clean_reason(p_reason);
  if p_suspended is null or p_category is null then
    raise exception 'INVALID_INPUT' using errcode = '22023';
  end if;
  perform private.check_report(p_report, p_profile, array[p_profile]);
  select * into v from public.profiles where id = p_profile for update;
  if not found then
    raise exception 'TARGET_NOT_FOUND' using errcode = 'P0002';
  end if;
  -- Staff (including oneself) are not suspended through moderation.
  if v.owner_user_id = auth.uid()
     or exists (select 1 from public.staff_roles s where s.user_id = v.owner_user_id) then
    raise exception 'CANNOT_SUSPEND_STAFF' using errcode = '42501';
  end if;

  if p_suspended then
    if v.status <> 'active' then
      raise exception 'NO_CHANGE' using errcode = 'QJ409';
    end if;
    update public.profiles set status = 'suspended' where id = v.id;
    perform set_config('qerjaan.invitation_actor', '', true);
    -- Another client's automatic run waiting on this worker pauses (the
    -- client chooses whether to continue).
    update public.match_runs r set status = 'paused'
    where r.status = 'awaiting_terms' and exists (
      select 1 from public.invitations i
      where i.gig_id = r.gig_id and i.worker_profile_id = v.id and i.status = 'accepted');
    update public.invitations set status = 'closed', closed_reason = 'suspended'
    where status in ('pending', 'accepted') and v.id in (client_profile_id, worker_profile_id);
    update public.match_runs r set status = 'cancelled', ended_at = now()
    from public.gig_requests g
    where g.id = r.gig_id and g.client_profile_id = v.id and r.status in ('running', 'awaiting_terms', 'paused');
    update public.gig_requests set matching_mode = 'manual'
    where client_profile_id = v.id and matching_mode = 'auto';
    perform set_config('qerjaan.engagement_actor', '', true);
    for e in
      select * from public.engagements
      where v.id in (client_profile_id, worker_profile_id)
        and status in ('confirmed', 'in_progress', 'completion_submitted')
      for update
    loop
      update public.engagements set status_before_review = status, status = 'under_review' where id = e.id;
      perform private.notify(case when e.client_profile_id = v.id then e.worker_profile_id else e.client_profile_id end,
        'engagement_under_review', e.invitation_id, e.id);
      v_frozen := v_frozen + 1;
    end loop;
  else
    if v.status <> 'suspended' then
      raise exception 'NO_CHANGE' using errcode = 'QJ409';
    end if;
    update public.profiles set status = 'active' where id = v.id;
  end if;

  perform private.log_moderation(case when p_suspended then 'suspend' else 'reinstate' end::public.moderation_action_type,
    v_reason, p_report, 'profile', v.id, v.id,
    jsonb_build_object('category', p_category, 'engagements_frozen', v_frozen));
  perform private.notice(v.id,
    case when p_suspended then 'account_suspended' else 'account_reinstated' end::public.moderation_notice_type,
    'profile', p_category);
end;
$$;

revoke all on function public.mod_set_suspended(uuid, boolean, text, public.report_category, uuid)
  from public, anon, authenticated;
grant execute on function public.mod_set_suspended(uuid, boolean, text, public.report_category, uuid) to authenticated;

-- Resolves an engagement under review (OQ-8 exits): back to its previous
-- state, completed, or cancelled. Both parties are told it was resolved.
create function public.mod_resolve_engagement(
  p_engagement uuid,
  p_outcome text,
  p_reason text,
  p_report uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
  e public.engagements;
begin
  perform private.require_moderator();
  v_reason := private.clean_reason(p_reason);
  if p_outcome is null or p_outcome not in ('restore', 'complete', 'cancel') then
    raise exception 'INVALID_INPUT' using errcode = '22023';
  end if;
  select * into e from public.engagements where id = p_engagement for update;
  if not found then
    raise exception 'TARGET_NOT_FOUND' using errcode = 'P0002';
  end if;
  if e.status <> 'under_review' then
    raise exception 'INVALID_TRANSITION' using errcode = 'QJ409';
  end if;
  perform private.refuse_own(e.client_profile_id);
  perform private.refuse_own(e.worker_profile_id);
  perform private.check_report(p_report, e.id, array[e.client_profile_id, e.worker_profile_id]);
  -- Work can only resume when both parties can act.
  if p_outcome = 'restore' and exists (
    select 1 from public.profiles p
    where p.id in (e.client_profile_id, e.worker_profile_id) and p.status <> 'active'
  ) then
    raise exception 'PARTY_NOT_ACTIVE' using errcode = 'QJ409';
  end if;

  perform set_config('qerjaan.engagement_actor', '', true);
  if p_outcome = 'restore' then
    update public.engagements set status = coalesce(status_before_review, 'confirmed'), status_before_review = null
    where id = e.id;
  elsif p_outcome = 'complete' then
    update public.engagements set status = 'completed', completed_at = now(), status_before_review = null
    where id = e.id;
  else
    update public.engagements set status = 'cancelled', cancelled_at = now(), cancel_reason = 'moderation',
      status_before_review = null
    where id = e.id;
  end if;
  -- A neutral notice: the engagement page shows the outcome.
  perform private.notify(e.client_profile_id, 'engagement_review_resolved', e.invitation_id, e.id);
  perform private.notify(e.worker_profile_id, 'engagement_review_resolved', e.invitation_id, e.id);
  perform private.log_moderation('engagement_resolve', v_reason, p_report, 'engagement', e.id, null,
    jsonb_build_object('outcome', p_outcome, 'from', e.status_before_review,
                       'client_profile_id', e.client_profile_id, 'worker_profile_id', e.worker_profile_id));
end;
$$;

revoke all on function public.mod_resolve_engagement(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.mod_resolve_engagement(uuid, text, text, uuid) to authenticated;

-- OQ-20: reads the conversation a report points to (a reported message, or
-- the chat of a reported engagement). Every read is logged.
create function public.mod_read_conversation(p_report uuid, p_reason text)
returns table (
  id uuid,
  sender_profile_id uuid,
  sender_display_name text,
  body text,
  is_hidden boolean,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v public.reports;
  v_conversation uuid;
begin
  perform private.require_moderator();
  v_reason := private.clean_reason(p_reason);
  select * into v from public.reports where reports.id = p_report;
  if not found then
    raise exception 'REPORT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v.status not in ('open', 'in_review') then
    raise exception 'REPORT_CLOSED' using errcode = 'QJ409';
  end if;
  perform private.refuse_own(v.target_profile_id);
  perform private.refuse_own(v.reporter_profile_id);
  if v.target_type = 'message' then
    select m.conversation_id into v_conversation from public.messages m where m.id = v.target_id;
  elsif v.target_type = 'engagement' then
    select c.id into v_conversation from public.engagements e
    join public.conversations c on c.invitation_id = e.invitation_id
    where e.id = v.target_id;
  end if;
  if v_conversation is null then
    raise exception 'NO_CONVERSATION' using errcode = 'P0002';
  end if;
  perform private.log_moderation('conversation_read', v_reason, v.id, v.target_type, v.target_id,
    v.target_profile_id, jsonb_build_object('conversation_id', v_conversation));
  -- The newest 500 messages, oldest first.
  return query
  select q.id, q.sender_profile_id, q.display_name, q.body, q.is_hidden, q.created_at
  from (
    select m.id, m.sender_profile_id, p.display_name, m.body, m.is_hidden, m.created_at
    from public.messages m
    left join public.profiles p on p.id = m.sender_profile_id
    where m.conversation_id = v_conversation
    order by m.created_at desc, m.id desc
    limit 500
  ) q
  order by q.created_at, q.id;
end;
$$;

revoke all on function public.mod_read_conversation(uuid, text) from public, anon, authenticated;
grant execute on function public.mod_read_conversation(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Notices for users. Suspended users still see their own (to know why).
-- ---------------------------------------------------------------------------
create function public.get_my_moderation_notices()
returns table (
  id uuid,
  type public.moderation_notice_type,
  target_type public.report_target_type,
  category public.report_category,
  is_read boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
  select n.id, n.type, n.target_type, n.category, n.read_at is not null, n.created_at
  from public.moderation_notices n
  join public.profiles p on p.id = n.recipient_profile_id
  where p.owner_user_id = auth.uid()
  order by n.created_at desc, n.id
  limit 20;
end;
$$;

revoke all on function public.get_my_moderation_notices() from public, anon, authenticated;
grant execute on function public.get_my_moderation_notices() to authenticated;

create function public.mark_my_moderation_notices_read()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.moderation_notices n set read_at = now()
  from public.profiles p
  where p.id = n.recipient_profile_id and p.owner_user_id = auth.uid() and n.read_at is null;
end;
$$;

revoke all on function public.mark_my_moderation_notices_read() from public, anon, authenticated;
grant execute on function public.mark_my_moderation_notices_read() to authenticated;

-- Moderation cancellations show as system cancellations (never as the other
-- party's doing; security review).
create or replace function public.get_my_engagements(p_engagement_id uuid default null)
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
         case when e.cancel_reason in ('blocked', 'moderation') then 'system' else e.cancel_reason end,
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

create or replace function public.get_engagement_timeline(p_engagement_id uuid)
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
         case when ev.reason in ('blocked', 'moderation') then 'system' else ev.reason end, ev.created_at
  from public.engagement_events ev
  join public.engagements e on e.id = ev.engagement_id
  where ev.engagement_id = p_engagement_id
    and v_profile_id in (e.client_profile_id, e.worker_profile_id)
    and not private.is_blocked(e.client_profile_id, e.worker_profile_id)
  order by ev.created_at, ev.id;
end;
$$;
