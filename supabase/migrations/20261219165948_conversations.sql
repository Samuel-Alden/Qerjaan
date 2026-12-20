-- M12 (MSG-01, MSG-02): conversations on invitations.
--
-- Product owner decisions (2026-12-19):
-- * A chat opens with every invitation (the worker can ask before accepting).
--   Only an invitation creates one: no cold direct messages (MSG-02).
-- * When the invitation ends (declined, expired, withdrawn, released, closed)
--   the chat stays readable and nobody can send. It continues into the
--   engagement (M13). A block hides it entirely for both.
-- * Live updates through Supabase Realtime: the browser reads messages
--   directly (read-only, RLS) and subscribes; sending is RPC only (ADR-3).
-- * Plain text; contact details and links allowed, with a safety reminder in
--   the UI (draft wording, OQ-21).
--
-- The two participants are the invitation's client and worker, stored on the
-- conversation row (no separate participants table: always exactly two).
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE,
--   QJ409 CONVERSATION_CLOSED, QJ429 RATE_LIMITED,
--   P0002 CONVERSATION_NOT_FOUND, 22023 INVALID_MESSAGE

insert into public.app_config (key, value, description) values
  ('messages_per_10_minutes', '60',
   'Messages a profile may send per 10 minutes (M12, anti-spam).');

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null unique references public.invitations (id) on delete cascade,
  client_profile_id uuid not null references public.profiles (id) on delete cascade,
  worker_profile_id uuid not null references public.profiles (id) on delete cascade,
  client_last_read_at timestamptz,
  worker_last_read_at timestamptz,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  check (client_profile_id <> worker_profile_id)
);

create index conversations_client_idx on public.conversations (client_profile_id, last_message_at desc);
create index conversations_worker_idx on public.conversations (worker_profile_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_profile_id uuid not null references public.profiles (id) on delete cascade,
  -- Plain text; line breaks and tabs allowed; no control, zero-width or
  -- direction characters (look-alike text).
  body text not null
    check (body = btrim(body) and char_length(body) between 1 and 2000
           and body !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]'),
  -- Moderation (M18); no write path yet.
  is_hidden boolean not null default false,
  -- The actual clock (not the transaction start), so order and unread marks
  -- stay exact for messages sent close together.
  created_at timestamptz not null default clock_timestamp()
);

create index messages_conversation_created_idx on public.messages (conversation_id, created_at, id);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Can the signed-in user see this conversation? A participant with an active
-- profile, and the two are not blocked either way. Used by RLS on both tables
-- (and so by Realtime, which applies the same policies per subscriber).
create function private.can_read_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversations c
    join public.profiles me on me.owner_user_id = auth.uid() and me.status = 'active'
    join public.invitations i on i.id = c.invitation_id
    join public.gig_requests g on g.id = i.gig_id
    where c.id = p_conversation_id
      and me.id in (c.client_profile_id, c.worker_profile_id)
      and not private.is_blocked(c.client_profile_id, c.worker_profile_id)
      -- A worker no longer reads chats for moderation-hidden gigs (as their inbox).
      and (me.id = c.client_profile_id or not g.is_hidden)
  );
$$;

revoke all on function private.can_read_conversation(uuid) from public, anon, authenticated;
grant execute on function private.can_read_conversation(uuid) to authenticated;

-- Not the *_last_read_at columns: they would show the other person when you
-- last opened the chat (security review). Unread marks come from the RPC.
grant select (
  id, invitation_id, client_profile_id, worker_profile_id, last_message_at, created_at
) on public.conversations to authenticated;
create policy conversations_select_participant
  on public.conversations for select to authenticated
  using ((select private.can_read_conversation(id)));

grant select (id, conversation_id, sender_profile_id, body, created_at)
  on public.messages to authenticated;
create policy messages_select_participant
  on public.messages for select to authenticated
  using (not is_hidden and (select private.can_read_conversation(conversation_id)));

-- Realtime: new messages reach subscribers who pass the policy above.
alter publication supabase_realtime add table public.messages;

-- MSG-01: every invitation gets its conversation.
create function private.create_conversation_for_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.conversations (invitation_id, client_profile_id, worker_profile_id)
  values (new.id, new.client_profile_id, new.worker_profile_id);
  return new;
end;
$$;

revoke all on function private.create_conversation_for_invitation() from public, anon, authenticated;

create trigger create_conversation_for_invitation
  after insert on public.invitations
  for each row execute function private.create_conversation_for_invitation();

-- Invitations sent before M12 get their conversation too.
insert into public.conversations (invitation_id, client_profile_id, worker_profile_id, created_at)
select i.id, i.client_profile_id, i.worker_profile_id, i.created_at
from public.invitations i
on conflict (invitation_id) do nothing;

-- Can messages be sent? While the invitation is live: pending (not expired),
-- accepted, or converted into an engagement (M13); and the gig not hidden.
create function private.conversation_is_open(p_conversation_id uuid)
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
      and private.invitation_effective_status(i) in ('pending', 'accepted', 'converted')
  );
$$;

revoke all on function private.conversation_is_open(uuid) from public, anon, authenticated;

create function public.send_message(p_conversation_id uuid, p_body text)
returns table (id uuid, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_conv public.conversations;
  v_body text := btrim(p_body);
  v_other uuid;
  v_id uuid;
  v_created timestamptz;
begin
  -- Validate first: a malformed body costs nothing more than this check.
  if v_body is null or char_length(v_body) not between 1 and 2000
     or v_body ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]' then
    raise exception 'INVALID_MESSAGE' using errcode = '22023';
  end if;
  perform private.check_rate_limit(
    'message_send', v_profile.id::text,
    private.config_int('messages_per_10_minutes')::integer, interval '10 minutes'
  );
  select c.* into v_conv from public.conversations c
  where c.id = p_conversation_id
    and v_profile.id in (c.client_profile_id, c.worker_profile_id)
  for update;
  -- Blocked pairs get the same answer as strangers: the chat is gone for them.
  if v_conv.id is null
     or private.is_blocked(v_conv.client_profile_id, v_conv.worker_profile_id) then
    raise exception 'CONVERSATION_NOT_FOUND' using errcode = 'P0002';
  end if;
  v_other := case when v_profile.id = v_conv.client_profile_id
                  then v_conv.worker_profile_id else v_conv.client_profile_id end;
  if not private.conversation_is_open(v_conv.id)
     or not exists (select 1 from public.profiles p where p.id = v_other and p.status = 'active') then
    raise exception 'CONVERSATION_CLOSED' using errcode = 'QJ409';
  end if;

  insert into public.messages (conversation_id, sender_profile_id, body)
  values (v_conv.id, v_profile.id, v_body)
  returning messages.id, messages.created_at into v_id, v_created;

  -- The sender's own read mark is left alone: replying must not mark the
  -- other person's unseen messages as read (security review).
  update public.conversations c set last_message_at = v_created where c.id = v_conv.id;
  return query select v_id, v_created;
end;
$$;

revoke all on function public.send_message(uuid, text) from public, anon, authenticated;
grant execute on function public.send_message(uuid, text) to authenticated;

-- Marks a conversation read for the caller (unread marks).
create function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := private.my_active_profile_id();
begin
  if not private.can_read_conversation(p_conversation_id) then
    raise exception 'CONVERSATION_NOT_FOUND' using errcode = 'P0002';
  end if;
  update public.conversations set
    client_last_read_at = case when v_profile_id = client_profile_id then clock_timestamp() else client_last_read_at end,
    worker_last_read_at = case when v_profile_id = worker_profile_id then clock_timestamp() else worker_last_read_at end
  where id = p_conversation_id;
end;
$$;

revoke all on function public.mark_conversation_read(uuid) from public, anon, authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- The caller's conversations (newest activity first), or one of them, with
-- what the list and the chat header need. Blocked pairs are left out.
create function public.get_my_conversations(p_conversation_id uuid default null)
returns table (
  id uuid,
  invitation_id uuid,
  gig_id uuid,
  gig_title text,
  my_role text,
  other_profile_id uuid,
  other_display_name text,
  other_avatar_path text,
  invitation_status public.invitation_status,
  is_open boolean,
  last_message_at timestamptz,
  last_message_preview text,
  is_unread boolean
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
  select c.id, c.invitation_id, g.id, g.title,
         case when c.client_profile_id = v_profile_id then 'client' else 'worker' end,
         o.id,
         case when o.status = 'active' then o.display_name end,
         case when o.status = 'active' then o.avatar_path end,
         private.invitation_effective_status(i),
         private.conversation_is_open(c.id) and o.status = 'active',
         c.last_message_at,
         (select left(m.body, 120) from public.messages m
          where m.conversation_id = c.id and not m.is_hidden
          order by m.created_at desc, m.id desc limit 1),
         c.last_message_at is not null and exists (
           select 1 from public.messages m
           where m.conversation_id = c.id and not m.is_hidden
             and m.sender_profile_id <> v_profile_id
             and m.created_at > coalesce(
               case when c.client_profile_id = v_profile_id then c.client_last_read_at
                    else c.worker_last_read_at end, '-infinity'::timestamptz))
  from public.conversations c
  join public.invitations i on i.id = c.invitation_id
  join public.gig_requests g on g.id = i.gig_id
  join public.profiles o on o.id = case when c.client_profile_id = v_profile_id
                                         then c.worker_profile_id else c.client_profile_id end
  where v_profile_id in (c.client_profile_id, c.worker_profile_id)
    and (p_conversation_id is null or c.id = p_conversation_id)
    and not private.is_blocked(c.client_profile_id, c.worker_profile_id)
    -- A worker no longer sees chats for moderation-hidden gigs (as their inbox).
    and (c.client_profile_id = v_profile_id or not g.is_hidden)
  order by coalesce(c.last_message_at, c.created_at) desc, c.id;
end;
$$;

revoke all on function public.get_my_conversations(uuid) from public, anon, authenticated;
grant execute on function public.get_my_conversations(uuid) to authenticated;
