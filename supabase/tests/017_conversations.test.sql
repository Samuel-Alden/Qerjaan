-- M12: conversations on invitations (MSG-01, MSG-02).
begin;
select plan(39);

insert into public.service_areas (slug, city, district, name, centre)
select v.slug, 'Kota Uji', 'Kecamatan Uji', v.name,
       extensions.st_project(extensions.st_setsrid(extensions.st_makepoint(116.9, -1.25), 4326)::extensions.geography,
                             v.metres, radians(90))
from (values ('c-client', 'Titik klien', 0), ('c-near', 'Uji 2 km', 2000)) as v (slug, name, metres);

select set_config('t.rumah', (select id::text from public.categories where slug = 'rumah-perbaikan'), true);
select set_config('t.pipa', (select id::text from public.skills where slug = 'perbaikan-pipa-ringan'), true);

create function pg_temp.worker(p_user text)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  perform tests.create_user(p_user);
  perform tests.authenticate_as(p_user);
  perform public.complete_onboarding('individual', 'C ' || p_user, null, true, false, true);
  perform public.set_my_skills(array[current_setting('t.pipa')::uuid]);
  perform public.set_my_service_area((select id from public.service_areas where slug = 'c-near'), 10000);
  perform public.set_my_worker_settings(true, true, true);
  select id into v_id from public.profiles where display_name = 'C ' || p_user;
  reset role;
  return v_id;
end $$;

-- Reads one conversation id for an invitation as the test owner.
create function pg_temp.conv(p_inv uuid) returns uuid
language sql security definer set search_path = '' as $$
  select id from public.conversations where invitation_id = p_inv
$$;
grant execute on function pg_temp.conv(uuid) to authenticated, anon;

select tests.create_user('ccli');
select tests.authenticate_as('ccli');
select public.complete_onboarding('individual', 'C ccli', null, true, true, false);
reset role;
select tests.create_user('cout');
select tests.authenticate_as('cout');
select public.complete_onboarding('individual', 'C cout', null, true, true, true);
reset role;
select set_config('t.w1', pg_temp.worker('cw1')::text, true);
select set_config('t.w2', pg_temp.worker('cw2')::text, true);
select set_config('t.w3', pg_temp.worker('cw3')::text, true);

select tests.authenticate_as('ccli');
select set_config('t.gig', public.save_gig(null, current_setting('t.rumah')::uuid, 'Perbaiki keran bocor',
  'Keran di dapur bocor dan perlu diperbaiki segera.', null, 'physical',
  'fixed', 100000, 100000, false, 'at', now() + interval '2 days', null, null,
  (select id from public.service_areas where slug = 'c-client'), 10000, null,
  array[current_setting('t.pipa')::uuid])::text, true);
select public.set_gig_status(current_setting('t.gig')::uuid, 'open');
select set_config('t.i1', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w1')::uuid)::text, true);
select set_config('t.i2', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w2')::uuid)::text, true);
select set_config('t.i3', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w3')::uuid)::text, true);
reset role;
select set_config('t.c1', pg_temp.conv(current_setting('t.i1')::uuid)::text, true);
select set_config('t.c2', pg_temp.conv(current_setting('t.i2')::uuid)::text, true);
select set_config('t.c3', pg_temp.conv(current_setting('t.i3')::uuid)::text, true);

select ok(current_setting('t.c1') <> '', 'every invitation gets a conversation (MSG-01)');
select is((select client_profile_id::text || worker_profile_id::text from public.conversations
  where id = current_setting('t.c1')::uuid),
  (select id::text from public.profiles where display_name = 'C ccli') || current_setting('t.w1'),
  'its participants are the invitation''s client and worker');

-- ---------------------------------------------------------------------------
-- Sending and reading
-- ---------------------------------------------------------------------------
select tests.authenticate_as('cw1');
select lives_ok($$ select public.send_message(current_setting('t.c1')::uuid, 'Halo, apakah kerannya merek apa?') $$,
  'the worker can ask before accepting');
reset role;
select tests.authenticate_as('ccli');
select lives_ok($$ select public.send_message(current_setting('t.c1')::uuid, e'Merek lokal.\nTerima kasih!') $$,
  'the client replies (line breaks allowed)');
select is((select count(*)::int from public.messages where conversation_id = current_setting('t.c1')::uuid), 2,
  'the client reads the messages');
select is((select count(*)::int from public.conversations), 3, 'the client sees their three conversations');
select throws_ok($$ select public.send_message(current_setting('t.c1')::uuid, '   ') $$, '22023', 'INVALID_MESSAGE', 'empty messages are refused');
select throws_ok($$ select public.send_message(current_setting('t.c1')::uuid, repeat('a', 2001)) $$, '22023', 'INVALID_MESSAGE', 'messages are at most 2 000 characters');
select throws_ok($$ select public.send_message(current_setting('t.c1')::uuid, e'tautan\u202e') $$, '22023', 'INVALID_MESSAGE', 'direction characters are refused');
select throws_ok($$ insert into public.messages (conversation_id, sender_profile_id, body)
  values (current_setting('t.c1')::uuid, current_setting('t.w1')::uuid, 'palsu') $$, '42501', null,
  'messages cannot be inserted directly (nor as someone else)');
select throws_ok($$ update public.messages set body = 'ubah' where conversation_id = current_setting('t.c1')::uuid $$,
  '42501', null, 'messages cannot be edited');
select throws_ok($$ delete from public.messages where conversation_id = current_setting('t.c1')::uuid $$,
  '42501', null, 'messages cannot be deleted');
reset role;

select tests.authenticate_as('cw1');
select is((select count(*)::int from public.messages), 2, 'the worker reads the messages');
select is((select count(*)::int from public.conversations), 1, 'the worker sees only their conversation');
select ok((select is_unread from public.get_my_conversations(current_setting('t.c1')::uuid)), 'the reply is unread for the worker');
select is((select last_message_preview from public.get_my_conversations(current_setting('t.c1')::uuid)),
  e'Merek lokal.\nTerima kasih!', 'the list shows the latest message');
select public.mark_conversation_read(current_setting('t.c1')::uuid);
select ok(not (select is_unread from public.get_my_conversations(current_setting('t.c1')::uuid)), 'marking read clears it');
select is((select my_role || '|' || other_display_name || '|' || is_open::text from public.get_my_conversations(current_setting('t.c1')::uuid)),
  'worker|C ccli|true', 'the header knows the role, the other person and that it is open');
reset role;

-- Read times are private (security review).
select tests.authenticate_as('ccli');
select throws_ok($$ select worker_last_read_at from public.conversations $$, '42501', null,
  'nobody can read when the other person last opened the chat');
-- Replying does not mark the other person's unseen messages as read.
reset role;
select tests.authenticate_as('cw1');
select public.send_message(current_setting('t.c1')::uuid, 'Pesan baru dari pekerja.');
reset role;
select tests.authenticate_as('ccli');
select public.send_message(current_setting('t.c1')::uuid, 'Balasan tanpa membaca dulu.');
select ok((select is_unread from public.get_my_conversations(current_setting('t.c1')::uuid)),
  'sending a reply does not clear the unread mark');
select public.mark_conversation_read(current_setting('t.c1')::uuid);
reset role;

-- Outsiders and anon.
select tests.authenticate_as('cout');
select is((select count(*)::int from public.messages), 0, 'outsiders read no messages');
select is((select count(*)::int from public.conversations), 0, 'outsiders see no conversations');
select throws_ok($$ select public.send_message(current_setting('t.c1')::uuid, 'menyusup') $$, 'P0002', 'CONVERSATION_NOT_FOUND',
  'outsiders cannot send');
select throws_ok($$ select public.mark_conversation_read(current_setting('t.c1')::uuid) $$, 'P0002', 'CONVERSATION_NOT_FOUND',
  'outsiders cannot mark read');
reset role;
select tests.authenticate_as('cw2');
select is((select count(*)::int from public.messages where conversation_id = current_setting('t.c1')::uuid), 0,
  'another invited worker cannot read someone else''s chat');
reset role;
select tests.authenticate_as_anon();
select throws_ok($$ select count(*) from public.messages $$, '42501', null, 'anon cannot read messages');
reset role;

-- A moderation-hidden gig: the worker no longer reads its chat; the client still does.
update public.gig_requests set is_hidden = true where id = current_setting('t.gig')::uuid;
select tests.authenticate_as('cw1');
select is((select count(*)::int from public.messages where conversation_id = current_setting('t.c1')::uuid), 0,
  'workers cannot read chats of hidden gigs');
reset role;
select tests.authenticate_as('ccli');
select ok((select count(*)::int from public.messages where conversation_id = current_setting('t.c1')::uuid) > 0,
  'the client still reads their own history');
reset role;
update public.gig_requests set is_hidden = false where id = current_setting('t.gig')::uuid;

-- Moderation-hidden messages are not readable.
update public.messages set is_hidden = true
where conversation_id = current_setting('t.c1')::uuid and body like 'Halo%';
select tests.authenticate_as('ccli');
select is((select count(*)::int from public.messages where conversation_id = current_setting('t.c1')::uuid), 3,
  'hidden messages are not shown');
reset role;

-- ---------------------------------------------------------------------------
-- When the invitation ends: read-only
-- ---------------------------------------------------------------------------
select tests.authenticate_as('cw2');
select public.send_message(current_setting('t.c2')::uuid, 'Maaf, saya sedang di luar kota.');
select public.respond_invitation(current_setting('t.i2')::uuid, false, 'not_available');
select throws_ok($$ select public.send_message(current_setting('t.c2')::uuid, 'satu lagi') $$, 'QJ409', 'CONVERSATION_CLOSED',
  'nobody can send once the invitation ended');
select is((select count(*)::int from public.messages where conversation_id = current_setting('t.c2')::uuid), 1,
  'the history stays readable');
select ok(not (select is_open from public.get_my_conversations(current_setting('t.c2')::uuid)), 'and the chat shows as closed');
reset role;

-- ---------------------------------------------------------------------------
-- A block hides the chat for both
-- ---------------------------------------------------------------------------
select tests.authenticate_as('cw3');
select public.send_message(current_setting('t.c3')::uuid, 'Bisa saya bantu.');
select public.block_profile((select id from public.profiles where display_name = 'C ccli'));
select is((select count(*)::int from public.messages where conversation_id = current_setting('t.c3')::uuid), 0,
  'the blocker no longer reads the chat');
select throws_ok($$ select public.send_message(current_setting('t.c3')::uuid, 'halo?') $$, 'P0002', 'CONVERSATION_NOT_FOUND',
  'a blocked pair cannot send');
reset role;
select tests.authenticate_as('ccli');
select is((select count(*)::int from public.get_my_conversations() where id = current_setting('t.c3')::uuid), 0,
  'the blocked side no longer lists it either');
select is((select count(*)::int from public.messages where conversation_id = current_setting('t.c3')::uuid), 0,
  'nor reads it');
reset role;

-- ---------------------------------------------------------------------------
-- Rate limit, suspension, Realtime
-- ---------------------------------------------------------------------------
update public.app_config set value = '1' where key = 'messages_per_10_minutes';
select tests.authenticate_as('ccli');
select throws_ok($$ select public.send_message(current_setting('t.c1')::uuid, 'lagi') $$, 'QJ429', 'RATE_LIMITED',
  'sending is rate limited');
reset role;
update public.app_config set value = '60' where key = 'messages_per_10_minutes';
update public.profiles set status = 'suspended' where id = current_setting('t.w1')::uuid;
select tests.authenticate_as('cw1');
select throws_ok($$ select public.send_message(current_setting('t.c1')::uuid, 'masih bisa?') $$, '42501', 'PROFILE_NOT_ACTIVE',
  'suspended accounts cannot send');
reset role;
select ok(exists (select 1 from pg_publication_tables
  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'),
  'messages are published for Realtime');

select * from finish();
rollback;
