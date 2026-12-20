-- M14: engagement lifecycle (ENG-03, ENG-08, OQ-7, PRD-8).
begin;
select plan(42);

insert into public.service_areas (slug, city, district, name, centre)
select v.slug, 'Kota Uji', 'Kecamatan Uji', v.name,
       extensions.st_project(extensions.st_setsrid(extensions.st_makepoint(116.9, -1.25), 4326)::extensions.geography,
                             v.metres, radians(90))
from (values ('l-client', 'Titik klien', 0), ('l-near', 'Uji 2 km', 2000)) as v (slug, name, metres);

select set_config('t.rumah', (select id::text from public.categories where slug = 'rumah-perbaikan'), true);
select set_config('t.pipa', (select id::text from public.skills where slug = 'perbaikan-pipa-ringan'), true);

-- Parity with the TypeScript table (src/modules/engagements/domain/transitions.test.ts).
select set_eq(
  $$ select from_status || '|' || action || '|' || to_status || '|' || actor from private.engagement_transitions() $$,
  array[
    'confirmed|start|in_progress|either',
    'confirmed|cancel|cancelled|either',
    'in_progress|submit_completion|completion_submitted|worker',
    'in_progress|cancel|cancelled|either',
    'completion_submitted|confirm_completion|completed|client',
    'completion_submitted|request_changes|in_progress|client'
  ],
  'the SQL transition table matches the TypeScript one'
);

create function pg_temp.worker(p_user text)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  perform tests.create_user(p_user);
  perform tests.authenticate_as(p_user);
  perform public.complete_onboarding('individual', 'L ' || p_user, null, true, false, true);
  perform public.set_my_skills(array[current_setting('t.pipa')::uuid]);
  perform public.set_my_service_area((select id from public.service_areas where slug = 'l-near'), 10000);
  perform public.set_my_worker_settings(true, true, true);
  select id into v_id from public.profiles where display_name = 'L ' || p_user;
  reset role;
  return v_id;
end $$;

-- A confirmed engagement between the client 'lcli' and a worker; returns its id.
create function pg_temp.engagement(p_worker text, p_worker_id uuid)
returns uuid language plpgsql as $$
declare v_gig uuid; v_inv uuid; v_eng uuid;
begin
  perform tests.authenticate_as('lcli');
  v_gig := public.save_gig(null, current_setting('t.rumah')::uuid, 'Perbaiki keran bocor',
    'Keran di dapur bocor dan perlu diperbaiki segera.', null, 'physical',
    'range', 50000, 200000, false, 'at', now() + interval '2 days', null, null,
    (select id from public.service_areas where slug = 'l-client'), 10000, 'Jl. Siklus No. 9',
    array[current_setting('t.pipa')::uuid]);
  perform public.set_gig_status(v_gig, 'open');
  v_inv := public.create_invitation(v_gig, p_worker_id);
  reset role;
  perform tests.authenticate_as(p_worker);
  perform public.respond_invitation(v_inv, true);
  perform public.propose_terms(v_inv, 'Memperbaiki keran dapur yang bocor dan memeriksa pipa.', null,
    'fixed', 120000, null, now() + interval '3 days', null);
  reset role;
  perform tests.authenticate_as('lcli');
  v_eng := public.confirm_terms(v_inv, 1);
  reset role;
  return v_eng;
end $$;

create function pg_temp.status(p_id uuid) returns text
language sql security definer set search_path = '' as $$ select status::text from public.engagements where id = p_id $$;
create function pg_temp.gig_of(p_eng uuid) returns uuid
language sql security definer set search_path = '' as $$ select gig_id from public.engagements where id = p_eng $$;
create function pg_temp.conv_of(p_eng uuid) returns uuid
language sql security definer set search_path = '' as $$
  select c.id from public.conversations c join public.engagements e on e.invitation_id = c.invitation_id where e.id = p_eng $$;
grant execute on function pg_temp.status(uuid), pg_temp.gig_of(uuid), pg_temp.conv_of(uuid) to authenticated;

select tests.create_user('lcli');
select tests.authenticate_as('lcli');
select public.complete_onboarding('individual', 'L lcli', null, true, true, false);
reset role;
select tests.create_user('lout');
select tests.authenticate_as('lout');
select public.complete_onboarding('individual', 'L lout', null, true, true, true);
reset role;
select set_config('t.w1', pg_temp.worker('lw1')::text, true);
select set_config('t.w2', pg_temp.worker('lw2')::text, true);
select set_config('t.w3', pg_temp.worker('lw3')::text, true);
select set_config('t.w4', pg_temp.worker('lw4')::text, true);

select set_config('t.e1', pg_temp.engagement('lw1', current_setting('t.w1')::uuid)::text, true);
select set_config('t.e2', pg_temp.engagement('lw2', current_setting('t.w2')::uuid)::text, true);
select set_config('t.e3', pg_temp.engagement('lw3', current_setting('t.w3')::uuid)::text, true);
select set_config('t.e4', pg_temp.engagement('lw4', current_setting('t.w4')::uuid)::text, true);

-- ---------------------------------------------------------------------------
-- The happy path, with a change request (OQ-7)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('lw1');
select throws_ok($$ select public.transition_engagement(current_setting('t.e1')::uuid, 'fly') $$, '22023', 'INVALID_ACTION',
  'unknown actions are refused');
select throws_ok($$ select public.transition_engagement(current_setting('t.e1')::uuid, 'submit_completion') $$,
  'QJ409', 'INVALID_TRANSITION', 'completion cannot be submitted before the work starts');
reset role;
select tests.authenticate_as('lcli');
select is(public.transition_engagement(current_setting('t.e1')::uuid, 'start'), 'in_progress'::public.engagement_status,
  'either party can mark the work started (here the client)');
select throws_ok($$ select public.transition_engagement(current_setting('t.e1')::uuid, 'submit_completion') $$,
  'QJ409', 'INVALID_TRANSITION', 'the client cannot submit completion');
reset role;
select tests.authenticate_as('lw1');
select is(public.transition_engagement(current_setting('t.e1')::uuid, 'submit_completion'),
  'completion_submitted'::public.engagement_status, 'the worker submits completion');
select throws_ok($$ select public.transition_engagement(current_setting('t.e1')::uuid, 'confirm_completion') $$,
  'QJ409', 'INVALID_TRANSITION', 'a worker cannot confirm completion');
reset role;
select tests.authenticate_as('lcli');
select is(public.transition_engagement(current_setting('t.e1')::uuid, 'request_changes'), 'in_progress'::public.engagement_status,
  'the client can request changes (OQ-7)');
reset role;
select ok((select completion_submitted_at is null from public.engagements where id = current_setting('t.e1')::uuid),
  'a change request clears the submission time');
select tests.authenticate_as('lw1');
select public.transition_engagement(current_setting('t.e1')::uuid, 'submit_completion');
reset role;
select tests.authenticate_as('lcli');
select is(public.transition_engagement(current_setting('t.e1')::uuid, 'confirm_completion'), 'completed'::public.engagement_status,
  'the client confirms completion');
select throws_ok($$ select public.transition_engagement(current_setting('t.e1')::uuid, 'cancel', 'other') $$,
  'QJ409', 'INVALID_TRANSITION', 'a completed engagement cannot be cancelled');
select is((select address_text from public.get_my_engagements(current_setting('t.e1')::uuid)), null,
  'the address is hidden once completed');
select ok((select completed_at is not null and started_at is not null from public.get_my_engagements(current_setting('t.e1')::uuid)),
  'the read includes the lifecycle times');
select is((select array_agg(to_status::text || ':' || actor_role order by created_at)
  from public.get_engagement_timeline(current_setting('t.e1')::uuid)),
  array['confirmed:client', 'in_progress:client', 'completion_submitted:worker', 'in_progress:client',
        'completion_submitted:worker', 'completed:client'],
  'the timeline records every step with who took it');
select is((select reason from public.get_engagement_timeline(current_setting('t.e1')::uuid) where to_status = 'in_progress'
  order by created_at desc limit 1), 'changes_requested', 'a change request is labelled');
select lives_ok($$ select public.send_message(pg_temp.conv_of(current_setting('t.e1')::uuid), 'Terima kasih, sudah beres!') $$,
  'the chat stays open after completion');
select throws_ok($$ select public.resolve_cancelled_gig(pg_temp.gig_of(current_setting('t.e1')::uuid), true) $$,
  'QJ409', 'INVALID_TRANSITION', 'a gig with a completed engagement cannot be reopened');
reset role;

-- ---------------------------------------------------------------------------
-- Cancelling (ENG-08) and reopening (PRD-8)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('lw2');
select throws_ok($$ select public.transition_engagement(current_setting('t.e2')::uuid, 'cancel') $$,
  '22023', 'INVALID_CANCEL_REASON', 'cancelling needs a reason');
select throws_ok($$ select public.transition_engagement(current_setting('t.e2')::uuid, 'cancel', 'blocked') $$,
  '22023', 'INVALID_CANCEL_REASON', '"blocked" is reserved for the system');
select throws_ok($$ select public.transition_engagement(current_setting('t.e2')::uuid, 'start', 'other') $$,
  '22023', 'INVALID_ARGUMENT', 'only cancelling takes a reason');
select is(public.transition_engagement(current_setting('t.e2')::uuid, 'cancel', 'schedule_conflict', 'Mendadak ada urusan keluarga.'),
  'cancelled'::public.engagement_status, 'either party can cancel with a reason and a note');
select is((select cancel_reason || '|' || cancel_note || '|' || cancelled_by_me::text
  from public.get_my_engagements(current_setting('t.e2')::uuid)),
  'schedule_conflict|Mendadak ada urusan keluarga.|true', 'the reason, note and who cancelled are recorded');
select throws_ok($$ select public.send_message(pg_temp.conv_of(current_setting('t.e2')::uuid), 'halo?') $$,
  'QJ409', 'CONVERSATION_CLOSED', 'the chat closes when the engagement is cancelled');
select throws_ok($$ select public.resolve_cancelled_gig(pg_temp.gig_of(current_setting('t.e2')::uuid), true) $$,
  '42501', 'CLIENT_NOT_ENABLED', 'only the client resolves the gig');
reset role;
select tests.authenticate_as('lout');
select throws_ok($$ select public.resolve_cancelled_gig(pg_temp.gig_of(current_setting('t.e2')::uuid), true) $$,
  'P0002', 'GIG_NOT_FOUND', 'another client cannot');
select throws_ok($$ select public.transition_engagement(current_setting('t.e3')::uuid, 'start') $$,
  'P0002', 'ENGAGEMENT_NOT_FOUND', 'an unrelated user cannot change an engagement');
select is((select count(*)::int from public.get_engagement_timeline(current_setting('t.e3')::uuid)), 0,
  'nor read its timeline');
reset role;
select tests.authenticate_as('lcli');
select is((select gig_status::text from public.get_my_engagements(current_setting('t.e2')::uuid)), 'filled',
  'after a cancellation the gig waits for the client''s choice');
select is(public.resolve_cancelled_gig(pg_temp.gig_of(current_setting('t.e2')::uuid), true), 'open'::public.gig_status,
  'the client reopens the gig');
select ok((select count(*) from public.search_eligible_workers(pg_temp.gig_of(current_setting('t.e2')::uuid))) >= 0,
  'the reopened gig can be searched again');
select throws_ok($$ select public.resolve_cancelled_gig(pg_temp.gig_of(current_setting('t.e2')::uuid), true) $$,
  'QJ409', 'INVALID_TRANSITION', 'an open gig is not resolved again');
select throws_ok($$ select public.create_invitation(pg_temp.gig_of(current_setting('t.e2')::uuid), current_setting('t.w2')::uuid) $$,
  'QJ409', 'INVITATION_COOLDOWN', 'the worker who just cancelled cannot be re-invited straight away');
reset role;
select tests.authenticate_as('lw2');
select is((select address_text from public.get_invitation(
  (select invitation_id from public.get_my_engagements(current_setting('t.e2')::uuid)))), null,
  'after a cancel and reopen the previous worker does not get the address back');
reset role;
select tests.authenticate_as('lcli');

select throws_ok($$ select public.transition_engagement(current_setting('t.e3')::uuid, 'cancel', 'other', e'catatan\u202e') $$,
  '22023', 'INVALID_NOTE', 'cancel notes reject direction characters');
select throws_ok($$ select public.transition_engagement(current_setting('t.e3')::uuid, 'cancel', 'other', repeat('a', 501)) $$,
  '22023', 'INVALID_NOTE', 'cancel notes are at most 500 characters');

-- Close instead, and an expired gig cannot be reopened.
select public.transition_engagement(current_setting('t.e3')::uuid, 'cancel', 'other');
reset role;
update public.gig_requests set starts_at = now() - interval '1 hour' where id = pg_temp.gig_of(current_setting('t.e3')::uuid);
select tests.authenticate_as('lcli');
select throws_ok($$ select public.resolve_cancelled_gig(pg_temp.gig_of(current_setting('t.e3')::uuid), true) $$,
  'QJ409', 'GIG_EXPIRED', 'a gig past its date cannot be reopened');
select is(public.resolve_cancelled_gig(pg_temp.gig_of(current_setting('t.e3')::uuid), false), 'cancelled'::public.gig_status,
  'the client closes it instead');
reset role;

-- A block-cancelled engagement shows as a neutral system cancellation (no
-- "you were blocked" signal after an unblock).
select set_config('t.cli', (select id::text from public.profiles where display_name = 'L lcli'), true);
select tests.authenticate_as('lw4');
select public.block_profile(current_setting('t.cli')::uuid);
select public.unblock_profile(current_setting('t.cli')::uuid);
reset role;
select tests.authenticate_as('lcli');
select is((select cancel_reason from public.get_my_engagements(current_setting('t.e4')::uuid)), 'system',
  'the reason reads "system", not "blocked"');
select is((select reason || '|' || actor_role from public.get_engagement_timeline(current_setting('t.e4')::uuid)
  where to_status = 'cancelled'), 'system|system', 'and so does the timeline');
reset role;

-- Suspended people cannot change engagements.
update public.profiles set status = 'suspended' where id = current_setting('t.w3')::uuid;
select tests.authenticate_as('lw3');
select throws_ok($$ select public.transition_engagement(current_setting('t.e3')::uuid, 'start') $$, '42501', 'PROFILE_NOT_ACTIVE',
  'a suspended party cannot act');
reset role;

-- Rate limit.
update public.app_config set value = '1' where key = 'engagement_writes_per_hour';
select tests.authenticate_as('lw1');
select throws_ok($$ select public.transition_engagement(current_setting('t.e1')::uuid, 'start') $$, 'QJ429', 'RATE_LIMITED',
  'status changes are rate limited');
reset role;
select is(pg_temp.status(current_setting('t.e1')::uuid), 'completed', 'and nothing changed');

select * from finish();
rollback;
