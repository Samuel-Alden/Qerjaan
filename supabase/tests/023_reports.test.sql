-- M18 part A: reports (MOD-01, ENG-07) and the OQ-8 freeze.
begin;
select plan(32);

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

-- ---------------------------------------------------------------------------
-- Filing
-- ---------------------------------------------------------------------------
select tests.authenticate_as('pout');
select set_config('t.r1', public.create_report('profile', current_setting('t.w1')::uuid, 'fraud', 'Akun palsu.')::text, true);
select ok(current_setting('t.r1') <> '', 'anyone signed in can report a profile');
select is(public.create_report('profile', current_setting('t.w1')::uuid, 'other'), current_setting('t.r1')::uuid,
  'a second report on the same target while one is open returns the open one');
select throws_ok($$ select public.create_report('profile', (select id from public.profiles where display_name = 'P pout'), 'other') $$,
  'P0002', 'TARGET_NOT_FOUND', 'nobody reports themselves');
select throws_ok($$ select public.create_report('profile', gen_random_uuid(), 'other') $$,
  'P0002', 'TARGET_NOT_FOUND', 'unknown targets are not found');
select throws_ok($$ select public.create_report('gig', pg_temp.gig_of(current_setting('t.e1')::uuid), 'other') $$,
  'P0002', 'TARGET_NOT_FOUND', 'a gig can only be reported by someone who can see it');
select throws_ok($$ select public.create_report('message', pg_temp.msg_by(current_setting('t.e1')::uuid, current_setting('t.w1')::uuid), 'harassment') $$,
  'P0002', 'TARGET_NOT_FOUND', 'nor a message by someone outside the chat');
select throws_ok($$ select public.create_report('engagement', current_setting('t.e1')::uuid, 'safety') $$,
  'P0002', 'TARGET_NOT_FOUND', 'nor an engagement by an outsider');
select throws_ok($$ select public.create_report('profile', current_setting('t.w2')::uuid, 'other', e'\n\n') $$,
  '22023', 'INVALID_DESCRIPTION', 'blank descriptions are refused');
select is((select count(*)::int from public.get_my_reports()), 1, 'the reporter sees their own report');
reset role;
select is((select snapshot ->> 'display_name' from public.reports where id = current_setting('t.r1')::uuid), 'P pw1',
  'a report keeps a snapshot of what was reported');
select tests.authenticate_as('pout');
select throws_ok($$ select count(*) from public.reports $$, '42501', null, 'reports are not readable through the API');
reset role;

select tests.authenticate_as('pw1');
select is((select count(*)::int from public.get_my_reports()), 0, 'the reported person sees nothing about it');
select throws_ok($$ select public.create_report('message', pg_temp.msg_by(current_setting('t.e1')::uuid, current_setting('t.w1')::uuid), 'other') $$,
  'P0002', 'TARGET_NOT_FOUND', 'nobody reports their own message');
reset role;
select tests.authenticate_as('pcli');
select lives_ok($$ select public.create_report('message', pg_temp.msg_by(current_setting('t.e1')::uuid, current_setting('t.w1')::uuid), 'harassment') $$,
  'a participant reports the other''s message');
reset role;
select tests.authenticate_as('pw1');
select lives_ok($$ select public.create_report('gig', pg_temp.gig_of(current_setting('t.e1')::uuid), 'prohibited_service') $$,
  'an invited worker can report the gig');
reset role;
select tests.authenticate_as_anon();
select throws_ok($$ select public.create_report('profile', current_setting('t.w1')::uuid, 'other') $$, '42501', null,
  'signed-out visitors cannot report');
reset role;

-- ---------------------------------------------------------------------------
-- OQ-8: only safety and payment-dispute reports freeze an engagement
-- ---------------------------------------------------------------------------
select tests.authenticate_as('pcli');
select set_config('t.r2', public.create_report('engagement', current_setting('t.e2')::uuid, 'other', 'Hanya catatan.')::text, true);
reset role;
select is(pg_temp.eng_status(current_setting('t.e2')::uuid), 'confirmed|-', 'other categories do not freeze');
-- Escalating the open report to a freezing category upgrades it and freezes.
select tests.authenticate_as('pcli');
select is(public.create_report('engagement', current_setting('t.e2')::uuid, 'safety', 'Ternyata membahayakan.'),
  current_setting('t.r2')::uuid, 'an escalation reuses the open report');
reset role;
select is(pg_temp.eng_status(current_setting('t.e2')::uuid), 'under_review|confirmed', 'and freezes the engagement');
select is((select category::text from public.reports where id = current_setting('t.r2')::uuid), 'safety',
  'with the new category');
select ok(exists (select 1 from public.notifications where recipient_profile_id = current_setting('t.w2')::uuid
  and type = 'engagement_under_review'), 'the other party is told it is under review (not by whom)');

select tests.authenticate_as('pw1');
select public.transition_engagement(current_setting('t.e1')::uuid, 'start');
select public.create_report('engagement', current_setting('t.e1')::uuid, 'payment_dispute', 'Belum dibayar.');
reset role;
select is(pg_temp.eng_status(current_setting('t.e1')::uuid), 'under_review|in_progress',
  'a payment dispute freezes the engagement and remembers its state');
select tests.authenticate_as('pw1');
select throws_ok($$ select public.transition_engagement(current_setting('t.e1')::uuid, 'submit_completion') $$,
  'QJ409', 'INVALID_TRANSITION', 'nobody can move a frozen engagement');
reset role;
select tests.authenticate_as('pcli');
select throws_ok($$ select public.transition_engagement(current_setting('t.e1')::uuid, 'cancel', 'other') $$,
  'QJ409', 'INVALID_TRANSITION', 'not even to cancel it');
select is((select status::text from public.get_my_engagements(current_setting('t.e1')::uuid)), 'under_review',
  'both parties see it is under review');
select public.block_profile(current_setting('t.w1')::uuid);
reset role;
select is(pg_temp.eng_status(current_setting('t.e1')::uuid), 'under_review|in_progress',
  'a block does not undo the freeze (the moderator decides)');

-- Blocked pairs cannot report each other's profile or content.
select tests.authenticate_as('pw2');
select public.block_profile((select id from public.profiles where display_name = 'P pout'));
reset role;
select tests.authenticate_as('pout');
select throws_ok($$ select public.create_report('profile', current_setting('t.w2')::uuid, 'harassment') $$,
  'P0002', 'TARGET_NOT_FOUND', 'someone blocked with the owner gets the same "not found"');
reset role;

-- ---------------------------------------------------------------------------
-- Rate limit and staff rights
-- ---------------------------------------------------------------------------
update public.app_config set value = '1' where key = 'reports_per_day';
select tests.authenticate_as('pout');
select throws_ok($$ select public.create_report('profile', current_setting('t.cli')::uuid, 'other') $$, 'QJ429', 'RATE_LIMITED',
  'reports are rate limited');
reset role;

select tests.create_user('pmod');
insert into public.staff_roles (user_id, role) values (tests.get_user_id('pmod'), 'moderator');
select tests.authenticate_as('pmod');
select ok(not private.is_moderator(), 'a moderator signed in with only a password has no rights (OQ-22)');
select ok(public.am_i_staff(), 'but is told they are staff, to set up two-factor');
reset role;
select tests.authenticate_as('pmod', null, 'aal2');
select ok(private.is_moderator(), 'with a two-factor session they do');
reset role;
select ok(not has_function_privilege('anon', 'public.am_i_staff()', 'execute'), 'anon cannot ask');

select * from finish();
rollback;
