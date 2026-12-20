-- M15 (MSG-04, MSG-05): in-app notifications.
--
-- Recommended overnight by engineering, pending product-owner confirmation
-- (DECISIONS M15-NOTIFICATIONS):
-- * In-app only (a bell with an unread count, live through Realtime, and a
--   history page). Email and push are P1 (MSG-06).
-- * Sent for: new invitation (worker); invitation accepted or declined
--   (client); invitation withdrawn or closed (worker); new terms version (the
--   other party); engagement confirmed and each lifecycle step (the other
--   party). Not for chat messages (the chat list has unread marks) and not
--   for system cancellations (a block must not announce itself).
-- * Expired invitations notify once the expiry job exists (M16; expiry is
--   lazy until then).
--
-- Rows hold ids and a type only: no gig text, address or contact details.
-- What a notification shows is joined at read time, so blocks, hidden gigs
-- and suspensions apply to old notifications too.
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE

create type public.notification_type as enum (
  'invitation_received', 'invitation_accepted', 'invitation_declined',
  'invitation_withdrawn', 'invitation_closed', 'terms_proposed',
  'engagement_confirmed', 'engagement_started', 'completion_submitted',
  'changes_requested', 'engagement_completed', 'engagement_cancelled'
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_profile_id uuid not null references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  invitation_id uuid references public.invitations (id) on delete cascade,
  engagement_id uuid references public.engagements (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  check (invitation_id is not null or engagement_id is not null)
);

create index notifications_recipient_idx on public.notifications (recipient_profile_id, created_at desc);
create index notifications_unread_idx on public.notifications (recipient_profile_id) where read_at is null;
create index notifications_invitation_idx on public.notifications (invitation_id) where invitation_id is not null;
create index notifications_engagement_idx on public.notifications (engagement_id) where engagement_id is not null;

alter table public.notifications enable row level security;

-- The caller's active profile id, or null (for RLS: never raises).
create function private.my_active_profile_id_or_null()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.profiles p where p.owner_user_id = auth.uid() and p.status = 'active';
$$;

revoke all on function private.my_active_profile_id_or_null() from public, anon, authenticated;
grant execute on function private.my_active_profile_id_or_null() to authenticated;

-- The recipient reads their own rows (for Realtime); everything shown is
-- resolved by get_my_notifications(). Writes only by triggers and RPCs.
grant select (id, recipient_profile_id, type, invitation_id, engagement_id, read_at, created_at)
  on public.notifications to authenticated;
-- Whether a notification about this invitation may be shown to its recipient:
-- the pair is not blocked and, for the worker, the gig is not hidden. The
-- same rule as get_my_notifications, so a direct read (or Realtime) cannot
-- reveal a block by differing from the list (security review).
create function private.can_see_notification(p_invitation_id uuid, p_recipient uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.invitations i
    join public.gig_requests g on g.id = i.gig_id
    where i.id = p_invitation_id
      and not private.is_blocked(i.client_profile_id, i.worker_profile_id)
      and (i.client_profile_id = p_recipient or not g.is_hidden)
  );
$$;

revoke all on function private.can_see_notification(uuid, uuid) from public, anon, authenticated;
grant execute on function private.can_see_notification(uuid, uuid) to authenticated;

create policy notifications_select_own
  on public.notifications for select to authenticated
  using (recipient_profile_id = (select private.my_active_profile_id_or_null())
         and private.can_see_notification(invitation_id, recipient_profile_id));

alter publication supabase_realtime add table public.notifications;

create function private.notify(
  p_recipient uuid, p_type public.notification_type, p_invitation uuid, p_engagement uuid
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (recipient_profile_id, type, invitation_id, engagement_id)
  values (p_recipient, p_type, p_invitation, p_engagement);
$$;

revoke all on function private.notify(uuid, public.notification_type, uuid, uuid) from public, anon, authenticated;

-- Invitations: new (worker), accepted/declined (client), withdrawn/closed
-- (worker). Closures caused by a block are not announced.
create function private.notify_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.worker_profile_id, 'invitation_received', new.id, null);
  elsif new.status is distinct from old.status then
    case new.status
      when 'accepted' then perform private.notify(new.client_profile_id, 'invitation_accepted', new.id, null);
      when 'declined' then perform private.notify(new.client_profile_id, 'invitation_declined', new.id, null);
      when 'withdrawn' then
        -- An invitation withdrawn before the worker saw it just disappears:
        -- invite/withdraw cycles must not pile up notifications (security review).
        delete from public.notifications n
        where n.invitation_id = new.id and n.type = 'invitation_received' and n.read_at is null;
        if not found then
          perform private.notify(new.worker_profile_id, 'invitation_withdrawn', new.id, null);
        end if;
      when 'closed' then
        if new.closed_reason is distinct from 'blocked' then
          perform private.notify(new.worker_profile_id, 'invitation_closed', new.id, null);
        end if;
      else null;
    end case;
  end if;
  return new;
end;
$$;

revoke all on function private.notify_invitation() from public, anon, authenticated;

create trigger notify_invitation
  after insert or update of status on public.invitations
  for each row execute function private.notify_invitation();

-- Terms: the other party of the proposer.
create function private.notify_terms()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invitations;
begin
  select i.* into v_inv from public.invitations i where i.id = new.invitation_id;
  perform private.notify(
    case when new.proposed_by_profile_id = v_inv.client_profile_id
         then v_inv.worker_profile_id else v_inv.client_profile_id end,
    'terms_proposed', new.invitation_id, null);
  return new;
end;
$$;

revoke all on function private.notify_terms() from public, anon, authenticated;

create trigger notify_terms
  after insert on public.agreement_terms
  for each row execute function private.notify_terms();

-- Engagements: the party who did not act (the actor is set by the RPCs;
-- system changes, such as a block, notify nobody).
create function private.notify_engagement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := nullif(current_setting('qerjaan.engagement_actor', true), '')::uuid;
  v_other uuid;
  v_type public.notification_type;
begin
  -- Only a party's own action notifies (a stale or system actor does not).
  if v_actor is null or v_actor not in (new.client_profile_id, new.worker_profile_id) then
    return new;
  end if;
  v_other := case when v_actor = new.client_profile_id then new.worker_profile_id else new.client_profile_id end;
  if tg_op = 'INSERT' then
    v_type := 'engagement_confirmed';
  elsif new.status is distinct from old.status then
    v_type := case
      when new.status = 'in_progress' and old.status = 'completion_submitted' then 'changes_requested'
      when new.status = 'in_progress' then 'engagement_started'
      when new.status = 'completion_submitted' then 'completion_submitted'
      when new.status = 'completed' then 'engagement_completed'
      when new.status = 'cancelled' then 'engagement_cancelled'
    end::public.notification_type;
  end if;
  if v_type is not null then
    perform private.notify(v_other, v_type, new.invitation_id, new.id);
  end if;
  return new;
end;
$$;

revoke all on function private.notify_engagement() from public, anon, authenticated;

create trigger notify_engagement
  after insert or update of status on public.engagements
  for each row execute function private.notify_engagement();

-- The caller's notifications, newest first, with what the list shows.
-- Notifications involving someone the caller is blocked with, or a
-- moderation-hidden gig they do not own, are left out.
create function public.get_my_notifications(p_limit integer default 50)
returns table (
  id uuid,
  type public.notification_type,
  invitation_id uuid,
  engagement_id uuid,
  gig_id uuid,
  gig_title text,
  other_display_name text,
  my_role text,
  is_read boolean,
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
  select n.id, n.type, n.invitation_id, n.engagement_id, g.id, g.title,
         case when o.status = 'active' then o.display_name end,
         case when i.client_profile_id = v_profile_id then 'client' else 'worker' end,
         n.read_at is not null, n.created_at
  from public.notifications n
  join public.invitations i on i.id = n.invitation_id
  join public.gig_requests g on g.id = i.gig_id
  join public.profiles o on o.id = case when i.client_profile_id = v_profile_id
                                         then i.worker_profile_id else i.client_profile_id end
  where n.recipient_profile_id = v_profile_id
    and not private.is_blocked(i.client_profile_id, i.worker_profile_id)
    and (i.client_profile_id = v_profile_id or not g.is_hidden)
  order by n.created_at desc, n.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
end;
$$;

revoke all on function public.get_my_notifications(integer) from public, anon, authenticated;
grant execute on function public.get_my_notifications(integer) to authenticated;

-- Unread count for the bell (same filters as the list).
create function public.count_my_unread_notifications()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := private.my_active_profile_id();
begin
  return (
    select count(*)::integer
    from public.notifications n
    join public.invitations i on i.id = n.invitation_id
    join public.gig_requests g on g.id = i.gig_id
    where n.recipient_profile_id = v_profile_id and n.read_at is null
      and not private.is_blocked(i.client_profile_id, i.worker_profile_id)
      and (i.client_profile_id = v_profile_id or not g.is_hidden)
  );
end;
$$;

revoke all on function public.count_my_unread_notifications() from public, anon, authenticated;
grant execute on function public.count_my_unread_notifications() to authenticated;

-- Marks the caller's notifications read: the given ids, or all when null.
create function public.mark_notifications_read(p_ids uuid[] default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := private.my_active_profile_id();
begin
  if p_ids is not null and cardinality(p_ids) > 100 then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  update public.notifications set read_at = now()
  where recipient_profile_id = v_profile_id and read_at is null
    and (p_ids is null or id = any (p_ids));
end;
$$;

revoke all on function public.mark_notifications_read(uuid[]) from public, anon, authenticated;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
