-- M18 part B: the moderation queue, actions, audit log and notices
-- (MOD-03, MOD-04, MOD-05, OQ-8, OQ-20).
begin;
select plan(50);

select set_config('t.digital', (select id::text from public.categories where slug = 'digital-kreatif'), true);
select set_config('t.foto', (select id::text from public.skills where slug = 'fotografi'), true);

create function pg_temp.worker(p_user text)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  perform tests.create_user(p_user);
  perform tests.authenticate_as(p_user);
  perform public.complete_onboarding('individual', 'P ' || p_user, null, true, false, true);
  perform public.set_my_skills(array[current_setting('t.foto')::uuid]);
  select id into v_id from public.profiles where display_name = 'P ' || p_user;
  reset role;
  return v_id;
end $$;

-- A confirmed remote engagement between 'pcli' and a worker; returns its id.
create function pg_temp.engagement(p_worker text, p_worker_id uuid)
returns uuid language plpgsql as $$
declare v_gig uuid; v_inv uuid; v_eng uuid;
begin
  perform tests.authenticate_as('pcli');
  v_gig := public.save_gig(null, current_setting('t.digital')::uuid, 'Foto produk toko',
    'Butuh foto produk untuk katalog online toko kami.', null, 'remote',
    'fixed', 150000, 150000, false, 'deadline', null, null, now() + interval '5 days',
    null, null, null, array[current_setting('t.foto')::uuid]);
  perform public.set_gig_status(v_gig, 'open');
  v_inv := public.create_invitation(v_gig, p_worker_id);
  reset role;
  perform tests.authenticate_as(p_worker);
  perform public.respond_invitation(v_inv, true);
  perform public.propose_terms(v_inv, 'Memotret dua puluh produk untuk katalog toko daring.', null,
    'fixed', 140000, null, now() + interval '3 days', null);
  reset role;
  perform tests.authenticate_as('pcli');
  v_eng := public.confirm_terms(v_inv, 1);
  reset role;
  return v_eng;
end $$;

create function pg_temp.eng_status(p_id uuid) returns text
language sql security definer set search_path = '' as $$
  select status::text || '|' || coalesce(status_before_review::text, '-') from public.engagements where id = p_id $$;
create function pg_temp.gig_of(p_eng uuid) returns uuid
language sql security definer set search_path = '' as $$ select gig_id from public.engagements where id = p_eng $$;
create function pg_temp.msg_by(p_eng uuid, p_sender uuid) returns uuid
language sql security definer set search_path = '' as $$
  select m.id from public.messages m join public.conversations c on c.id = m.conversation_id
  join public.engagements e on e.invitation_id = c.invitation_id
  where e.id = p_eng and m.sender_profile_id = p_sender limit 1 $$;
create function pg_temp.conv_of(p_eng uuid) returns uuid
language sql security definer set search_path = '' as $$
  select c.id from public.conversations c join public.engagements e on e.invitation_id = c.invitation_id where e.id = p_eng $$;
grant execute on function pg_temp.eng_status(uuid), pg_temp.gig_of(uuid), pg_temp.msg_by(uuid, uuid), pg_temp.conv_of(uuid)
  to authenticated;

select tests.create_user('pcli');
select tests.authenticate_as('pcli');
select public.complete_onboarding('individual', 'P pcli', null, true, true, false);
reset role;
select set_config('t.cli', (select id::text from public.profiles where display_name = 'P pcli'), true);
select tests.create_user('pout');
select tests.authenticate_as('pout');
select public.complete_onboarding('individual', 'P pout', null, true, true, false);
reset role;
select set_config('t.w1', pg_temp.worker('pw1')::text, true);
select set_config('t.w2', pg_temp.worker('pw2')::text, true);

select set_config('t.e1', pg_temp.engagement('pw1', current_setting('t.w1')::uuid)::text, true);
select set_config('t.e2', pg_temp.engagement('pw2', current_setting('t.w2')::uuid)::text, true);
select tests.authenticate_as('pw1');
select public.send_message(pg_temp.conv_of(current_setting('t.e1')::uuid), 'Halo, ini pesan uji.');
reset role;


select tests.create_user('pmod');
insert into public.staff_roles (user_id, role) values (tests.get_user_id('pmod'), 'moderator');
select tests.create_user('pstaffw');
select tests.authenticate_as('pstaffw');
select public.complete_onboarding('individual', 'P pstaffw', null, true, true, false);
reset role;
insert into public.staff_roles (user_id, role) values (tests.get_user_id('pstaffw'), 'moderator');

-- A listing by pw2, and reports from pout.
select tests.authenticate_as('pw2');
select set_config('t.listing', public.save_listing(null, current_setting('t.digital')::uuid, 'Foto produk katalog',
  'Saya memotret produk untuk katalog toko daring dengan rapi.', 'remote', 'fixed', 100000, null,
  array[current_setting('t.foto')::uuid])::text, true);
select public.set_listing_status(current_setting('t.listing')::uuid, 'active');
reset role;
select tests.authenticate_as('pout');
select set_config('t.r_listing', public.create_report('listing', current_setting('t.listing')::uuid, 'fraud',
  'Minta transfer di muka.')::text, true);
select set_config('t.r_profile', public.create_report('profile', current_setting('t.w2')::uuid, 'other')::text, true);
reset role;
select tests.authenticate_as('pcli');
select set_config('t.r_msg', public.create_report('message',
  pg_temp.msg_by(current_setting('t.e1')::uuid, current_setting('t.w1')::uuid), 'harassment')::text, true);
select set_config('t.r_eng', public.create_report('engagement', current_setting('t.e1')::uuid, 'safety',
  'Pekerja mengancam.')::text, true);
reset role;

-- ---------------------------------------------------------------------------
-- Access: staff with two-factor only
-- ---------------------------------------------------------------------------
select tests.authenticate_as('pout');
select throws_ok($$ select * from public.mod_list_reports() $$, '42501', 'FORBIDDEN', 'users cannot open the queue');
select throws_ok($$ select public.mod_get_report(current_setting('t.r_listing')::uuid) $$, '42501', 'FORBIDDEN',
  'users cannot read a report');
reset role;
select tests.authenticate_as('pmod');
select throws_ok($$ select * from public.mod_list_reports() $$, '42501', 'FORBIDDEN',
  'a moderator without a two-factor session cannot open the queue');
reset role;

select tests.authenticate_as('pmod', null, 'aal2');
select is((select count(*)::int from public.mod_list_reports(null, 200) where id in (current_setting('t.r_listing')::uuid,
  current_setting('t.r_profile')::uuid, current_setting('t.r_msg')::uuid, current_setting('t.r_eng')::uuid)), 4,
  'the queue lists open reports');
select ok(not exists (
  select 1 from (select category in ('safety', 'payment_dispute') as urgent,
                        lag(category in ('safety', 'payment_dispute')) over (order by n) as prev_urgent
                 from public.mod_list_reports(null, 200) with ordinality as q(id, target_type, target_id, target_profile_id,
                   target_display_name, category, status, has_description, assigned_to_me, open_on_target, created_at, n)) x
  where x.urgent and not x.prev_urgent), 'safety reports come first');
select is(public.mod_get_report(current_setting('t.r_listing')::uuid) -> 'snapshot' ->> 'title', 'Foto produk katalog',
  'a report shows the snapshot');
select is(public.mod_get_report(current_setting('t.r_listing')::uuid) -> 'reporter' ->> 'display_name', 'P pout',
  'and who reported it (staff only)');
select is(public.mod_get_report(current_setting('t.r_eng')::uuid) -> 'target_state' ->> 'status', 'under_review',
  'and the current state of the target');

-- Report status
select lives_ok($$ select public.mod_update_report(current_setting('t.r_listing')::uuid, 'in_review', 'Saya tangani.') $$,
  'a moderator takes a report');
select ok((select assigned_to_me from public.mod_list_reports() where id = current_setting('t.r_listing')::uuid),
  'it is assigned to them');
select throws_ok($$ select public.mod_update_report(current_setting('t.r_listing')::uuid, 'in_review', 'Lagi.') $$,
  'QJ409', 'INVALID_TRANSITION', 'a report cannot repeat its state');
select throws_ok($$ select public.mod_update_report(current_setting('t.r_listing')::uuid, 'actioned', '   ') $$,
  '22023', 'INVALID_REASON', 'every action needs a reason');
select lives_ok($$ select public.mod_add_note(current_setting('t.r_listing')::uuid, 'Cek riwayat pemilik.') $$,
  'a moderator adds a private note');

-- Hide / unhide
select lives_ok($$ select public.mod_set_hidden('listing', current_setting('t.listing')::uuid, true,
  'Penipuan transfer di muka.', 'fraud', current_setting('t.r_listing')::uuid) $$, 'a moderator hides a listing');
select throws_ok($$ select public.mod_set_hidden('listing', current_setting('t.listing')::uuid, true,
  'Lagi.', 'fraud') $$, 'QJ409', 'NO_CHANGE', 'hiding twice is refused');
select throws_ok($$ select public.mod_set_hidden('engagement', current_setting('t.e1')::uuid, true, 'x', 'other') $$,
  '22023', 'NOT_HIDEABLE', 'engagements are resolved, not hidden');
select lives_ok($$ select public.mod_update_report(current_setting('t.r_listing')::uuid, 'actioned', 'Disembunyikan.') $$,
  'and closes the report');
reset role;
select tests.authenticate_as('pout');
select is((select count(*)::int from public.service_listings where id = current_setting('t.listing')::uuid), 0,
  'the hidden listing is gone for others');
select is((select type::text from public.get_my_moderation_notices() limit 1), 'report_reviewed',
  'the reporter hears that their report was reviewed');
select is((select status::text from public.get_my_reports() where id = current_setting('t.r_listing')::uuid),
  'actioned', 'and sees the status');
reset role;
select tests.authenticate_as('pw2');
select is((select type::text || '|' || category::text from public.get_my_moderation_notices() limit 1),
  'content_hidden|fraud', 'the owner is told it was hidden, with the policy category');
reset role;

-- Hidden message
select tests.authenticate_as('pmod', null, 'aal2');
select lives_ok($$ select public.mod_set_hidden('message', pg_temp.msg_by(current_setting('t.e1')::uuid,
  current_setting('t.w1')::uuid), true, 'Ancaman.', 'harassment', current_setting('t.r_msg')::uuid) $$,
  'a moderator hides a message');
reset role;
select tests.authenticate_as('pcli');
select is((select count(*)::int from public.messages where conversation_id = pg_temp.conv_of(current_setting('t.e1')::uuid)),
  0, 'participants no longer see the hidden message');
reset role;

-- OQ-20: reading a reported conversation is logged
select tests.authenticate_as('pmod', null, 'aal2');
select is((select count(*)::int from public.mod_read_conversation(current_setting('t.r_eng')::uuid, 'Periksa ancaman.')),
  1, 'a moderator reads the chat linked to a report');
select throws_ok($$ select * from public.mod_read_conversation(current_setting('t.r_profile')::uuid, 'Ingin tahu.') $$,
  'P0002', 'NO_CONVERSATION', 'but not without a report that points to a chat');
reset role;
select is((select count(*)::int from public.moderation_actions where action = 'conversation_read'), 1,
  'every read is in the audit log');

-- OQ-8 exits
select tests.authenticate_as('pmod', null, 'aal2');
select throws_ok($$ select public.mod_resolve_engagement(current_setting('t.e2')::uuid, 'restore', 'x') $$,
  'QJ409', 'INVALID_TRANSITION', 'only engagements under review can be resolved');
select lives_ok($$ select public.mod_resolve_engagement(current_setting('t.e1')::uuid, 'restore', 'Sudah aman.',
  current_setting('t.r_eng')::uuid) $$, 'a moderator restores a frozen engagement');
reset role;
select is(pg_temp.eng_status(current_setting('t.e1')::uuid), 'confirmed|-', 'it returns to its previous state');
select is((select count(*)::int from public.notifications where engagement_id = current_setting('t.e1')::uuid
  and type = 'engagement_review_resolved'), 2, 'both parties are told');

-- Suspension closes and freezes
select tests.authenticate_as('pmod', null, 'aal2');
select throws_ok($$ select public.mod_set_suspended((select id from public.profiles where display_name = 'P pstaffw'),
  true, 'x', 'other') $$, '42501', 'CANNOT_SUSPEND_STAFF', 'staff cannot be suspended through moderation');
select lives_ok($$ select public.mod_set_suspended(current_setting('t.w1')::uuid, true, 'Ancaman berulang.',
  'harassment', current_setting('t.r_eng')::uuid) $$, 'a moderator suspends an account');
reset role;
select is((select status::text from public.profiles where id = current_setting('t.w1')::uuid), 'suspended',
  'the account is suspended');
select is(pg_temp.eng_status(current_setting('t.e1')::uuid), 'under_review|confirmed',
  'their active engagements are frozen');
select tests.authenticate_as('pmod', null, 'aal2');
select is(jsonb_array_length(public.mod_get_report(current_setting('t.r_msg')::uuid) -> 'frozen_engagements'), 1,
  'a report about the suspended person lists their frozen engagements');
select throws_ok($$ select public.mod_resolve_engagement(current_setting('t.e1')::uuid, 'restore', 'Lanjutkan.') $$,
  'QJ409', 'PARTY_NOT_ACTIVE', 'work cannot resume while a party is suspended');
select throws_ok($$ select public.mod_resolve_engagement(current_setting('t.e1')::uuid, 'cancel', 'x',
  current_setting('t.r_listing')::uuid) $$, 'P0002', 'REPORT_NOT_FOUND', 'an action cannot be filed under an unrelated report');
reset role;
select tests.authenticate_as('pw1');
select is((select type::text from public.get_my_moderation_notices() limit 1), 'account_suspended',
  'the suspended person still sees why');
reset role;

select tests.authenticate_as('pmod', null, 'aal2');
select lives_ok($$ select public.mod_resolve_engagement(current_setting('t.e1')::uuid, 'cancel', 'Dibatalkan moderator.') $$,
  'a moderator cancels the frozen engagement');
select lives_ok($$ select public.mod_set_suspended(current_setting('t.w1')::uuid, false, 'Banding diterima.', 'harassment') $$,
  'and can reinstate the account (reversible)');
reset role;
select is(pg_temp.eng_status(current_setting('t.e1')::uuid), 'cancelled|-', 'the engagement is cancelled');
select tests.authenticate_as('pcli');
select is((select cancel_reason from public.get_my_engagements(current_setting('t.e1')::uuid)), 'system',
  'a moderation cancellation shows as a system cancellation, not the other party''s');
reset role;
select is((select status::text from public.profiles where id = current_setting('t.w1')::uuid), 'active',
  'the account is active again');

-- Moderators do not handle their own cases; closed reports keep chats closed.
select tests.authenticate_as('pstaffw');
select set_config('t.r_staff', public.create_report('profile', current_setting('t.cli')::uuid, 'other')::text, true);
reset role;
select tests.authenticate_as('pcli');
select set_config('t.r_about_staff', public.create_report('profile',
  (select id from public.profiles where display_name = 'P pstaffw'), 'other')::text, true);
reset role;
select tests.authenticate_as('pstaffw', null, 'aal2');
select throws_ok($$ select public.mod_update_report(current_setting('t.r_about_staff')::uuid, 'dismissed', 'Bukan apa-apa.') $$,
  '42501', 'OWN_CASE', 'a moderator cannot close a report about themselves');
reset role;
select tests.authenticate_as('pmod', null, 'aal2');
select public.mod_update_report(current_setting('t.r_msg')::uuid, 'actioned', 'Selesai.');
select throws_ok($$ select * from public.mod_read_conversation(current_setting('t.r_msg')::uuid, 'Lagi.') $$,
  'QJ409', 'REPORT_CLOSED', 'a closed report no longer opens the chat');
reset role;

-- Audit log
select ok((select count(*) from public.moderation_actions) >= 10, 'every action is in the audit log');
select throws_ok($$ update public.moderation_actions set reason = 'diubah' $$, '42501', 'AUDIT_LOG_APPEND_ONLY',
  'the audit log cannot be changed');
select tests.authenticate_as('pmod', null, 'aal2');
select throws_ok($$ select count(*) from public.moderation_actions $$, '42501', null,
  'not even staff read the audit log directly');
reset role;
select set_config('t.audit_before', (select count(*)::text from public.moderation_actions), true);
select lives_ok($$ delete from public.profiles where display_name = 'P pout' $$,
  'a reporter''s profile (and their reports) can still be deleted');
select is((select count(*)::text from public.moderation_actions), current_setting('t.audit_before'),
  'and its audit history stays');

select * from finish();
rollback;
