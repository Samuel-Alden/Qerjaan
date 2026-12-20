-- M16: automatic matching and due work (GIG-06, GIG-07, OQ-4, OQ-5, OQ-6, PRD-7).
begin;
select plan(47);

select set_config('t.digital', (select id::text from public.categories where slug = 'digital-kreatif'), true);
select set_config('t.foto', (select id::text from public.skills where slug = 'fotografi'), true);
select set_config('t.desain', (select id::text from public.skills where slug = 'desain-grafis'), true);

-- Remote workers (default settings: taking remote work) with a skill.
create function pg_temp.worker(p_user text, p_skill text default 't.foto')
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  perform tests.create_user(p_user);
  perform tests.authenticate_as(p_user);
  perform public.complete_onboarding('individual', 'A ' || p_user, null, true, false, true);
  perform public.set_my_skills(array[current_setting(p_skill)::uuid]);
  select id into v_id from public.profiles where display_name = 'A ' || p_user;
  reset role;
  return v_id;
end $$;

create function pg_temp.gig() returns uuid language plpgsql as $$
declare v_id uuid;
begin
  v_id := public.save_gig(null, current_setting('t.digital')::uuid, 'Foto produk toko',
    'Butuh foto produk untuk katalog online toko kami.', null, 'remote',
    'fixed', 150000, 150000, false, 'deadline', null, null, now() + interval '5 days',
    null, null, null, array[current_setting('t.foto')::uuid]);
  perform public.set_gig_status(v_id, 'open');
  return v_id;
end $$;

-- A ranked snapshot as the app sends it.
create function pg_temp.snapshot(variadic p_ids uuid[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('worker_profile_id', x.id, 'score', 9000 - x.n * 100,
                                      'components', jsonb_build_object('skill', 10000)) order by x.n)
  from unnest(p_ids) with ordinality as x(id, n);
$$;
grant execute on function pg_temp.snapshot(uuid[]) to authenticated;

-- Reads as the test owner.
create function pg_temp.pending_of(p_gig uuid) returns uuid
language sql security definer set search_path = '' as $$
  select worker_profile_id from public.invitations where gig_id = p_gig and status = 'pending' $$;
create function pg_temp.pending_inv(p_gig uuid) returns uuid
language sql security definer set search_path = '' as $$
  select id from public.invitations where gig_id = p_gig and status = 'pending' $$;
create function pg_temp.run_status(p_gig uuid) returns text
language sql security definer set search_path = '' as $$
  select status::text from public.match_runs where gig_id = p_gig order by created_at desc limit 1 $$;
create function pg_temp.mode(p_gig uuid) returns text
language sql security definer set search_path = '' as $$ select matching_mode::text from public.gig_requests where id = p_gig $$;
grant execute on function pg_temp.pending_of(uuid), pg_temp.pending_inv(uuid), pg_temp.run_status(uuid), pg_temp.mode(uuid) to authenticated;

select tests.create_user('acli');
select tests.authenticate_as('acli');
select public.complete_onboarding('individual', 'A acli', null, true, true, false);
reset role;
select set_config('t.cli', (select id::text from public.profiles where display_name = 'A acli'), true);
select tests.create_user('aout');
select tests.authenticate_as('aout');
select public.complete_onboarding('individual', 'A aout', null, true, true, false);
reset role;
select set_config('t.w1', pg_temp.worker('aw1')::text, true);
select set_config('t.w2', pg_temp.worker('aw2')::text, true);
select set_config('t.w3', pg_temp.worker('aw3')::text, true);
select set_config('t.wx', pg_temp.worker('awx', 't.desain')::text, true);   -- lacks the skill

-- ---------------------------------------------------------------------------
-- Starting
-- ---------------------------------------------------------------------------
select tests.authenticate_as('acli');
select set_config('t.gig', pg_temp.gig()::text, true);
select throws_ok($$ select public.start_match_run(current_setting('t.gig')::uuid, '[]'::jsonb) $$,
  '22023', 'INVALID_CANDIDATES', 'a run needs candidates');
select throws_ok($$ select public.start_match_run(current_setting('t.gig')::uuid, '[{"worker_profile_id":"x","score":1}]'::jsonb) $$,
  '22023', 'INVALID_CANDIDATES', 'malformed candidates are refused');
select lives_ok($$ select public.start_match_run(current_setting('t.gig')::uuid,
  pg_temp.snapshot(current_setting('t.wx')::uuid, current_setting('t.w1')::uuid, current_setting('t.w2')::uuid, current_setting('t.w3')::uuid)) $$,
  'the client starts an automatic run');
reset role;
select is(pg_temp.pending_of(current_setting('t.gig')::uuid), current_setting('t.w1')::uuid,
  'an ineligible candidate in the snapshot is skipped; the best eligible one is invited');
select ok(not exists (select 1 from public.match_candidates where worker_profile_id = current_setting('t.wx')::uuid),
  'an id the hard filters exclude is dropped from the snapshot');
select ok((select count from private.rate_limits where bucket = 'invitation_ineligible' and subject = current_setting('t.cli')) >= 1,
  'and costs one ineligible attempt, like a refused manual invitation');
select ok((select expires_at between now() + interval '119 minutes' and now() + interval '121 minutes'
  from public.invitations where id = pg_temp.pending_inv(current_setting('t.gig')::uuid)),
  'automatic invitations expire after 2 hours (PRD-7)');
select is(pg_temp.mode(current_setting('t.gig')::uuid), 'auto', 'the gig is in automatic mode');
select is((select attempts || '/' || max_attempts || '|' || scoring_version from public.match_runs
  where gig_id = current_setting('t.gig')::uuid), '1/5|v1.1', 'attempts and config are snapshotted on the run');

select tests.authenticate_as('acli');
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w3')::uuid) $$,
  'QJ409', 'AUTO_MATCH_ACTIVE', 'no manual invitations during a run (OQ-4)');
select throws_ok($$ select public.start_match_run(current_setting('t.gig')::uuid, pg_temp.snapshot(current_setting('t.w3')::uuid)) $$,
  'QJ409', 'INVITATIONS_ACTIVE', 'and no second run while an invitation is out');
select is((select status::text || '|' || attempts from public.get_match_run(current_setting('t.gig')::uuid)), 'running|1',
  'the client sees the run');
select is((select current_worker_name from public.get_match_run(current_setting('t.gig')::uuid)), 'A aw1',
  'and who is invited now');
reset role;
select tests.authenticate_as('aout');
select is((select count(*)::int from public.get_match_run(current_setting('t.gig')::uuid)), 0, 'others see nothing');
select throws_ok($$ select public.start_match_run(current_setting('t.gig')::uuid, pg_temp.snapshot(current_setting('t.w3')::uuid)) $$,
  'P0002', 'GIG_NOT_FOUND', 'only the owner starts a run');
reset role;
select tests.authenticate_as('aw1');
select throws_ok($$ select count(*) from public.match_runs $$, '42501', null, 'runs are not readable through the API');
reset role;

-- ---------------------------------------------------------------------------
-- Advancing: decline, expiry (due work), acceptance, terms timeout
-- ---------------------------------------------------------------------------
select tests.authenticate_as('aw1');
select public.respond_invitation(pg_temp.pending_inv(current_setting('t.gig')::uuid), false, 'not_available');
reset role;
select is(pg_temp.pending_of(current_setting('t.gig')::uuid), current_setting('t.w2')::uuid,
  'a decline invites the next candidate at once (GIG-07)');

update public.invitations set expires_at = now() - interval '1 minute'
where id = pg_temp.pending_inv(current_setting('t.gig')::uuid);
select ok((private.process_due_work() ->> 'expired_invitations')::int >= 1, 'due work expires the invitation');
select is(pg_temp.pending_of(current_setting('t.gig')::uuid), current_setting('t.w3')::uuid,
  'and the run moves on to the next candidate');
select ok(exists (select 1 from public.notifications where recipient_profile_id = current_setting('t.cli')::uuid
  and type = 'invitation_expired'), 'the client hears about the expiry');
select is((select array_agg(outcome::text order by rank) from public.match_candidates c
  join public.match_runs r on r.id = c.run_id where r.gig_id = current_setting('t.gig')::uuid),
  array['declined', 'expired', 'invited'], 'each candidate''s outcome is recorded');

select tests.authenticate_as('aw3');
select public.respond_invitation(pg_temp.pending_inv(current_setting('t.gig')::uuid), true);
reset role;
select is(pg_temp.run_status(current_setting('t.gig')::uuid), 'awaiting_terms', 'an acceptance waits for terms');
update public.invitations set responded_at = now() - interval '25 hours'
where gig_id = current_setting('t.gig')::uuid and status = 'accepted';
select ok((private.process_due_work() ->> 'abandoned_terms')::int >= 1, 'due work abandons terms after 24 h');
select is(pg_temp.run_status(current_setting('t.gig')::uuid), 'paused', 'and the run pauses (OQ-6)');

select tests.authenticate_as('acli');
select lives_ok($$ select public.resume_match_run(current_setting('t.gig')::uuid) $$, 'the client resumes');
reset role;
select is(pg_temp.run_status(current_setting('t.gig')::uuid), 'exhausted', 'with nobody left, the run is exhausted');
select is(pg_temp.mode(current_setting('t.gig')::uuid), 'manual', 'and the gig is back in manual mode');

-- ---------------------------------------------------------------------------
-- Stop (OQ-5), max attempts, success, gig cancellation
-- ---------------------------------------------------------------------------
select tests.authenticate_as('acli');
select set_config('t.gig2', pg_temp.gig()::text, true);
select public.start_match_run(current_setting('t.gig2')::uuid, pg_temp.snapshot(current_setting('t.w1')::uuid, current_setting('t.w2')::uuid));
select set_config('t.i2', pg_temp.pending_inv(current_setting('t.gig2')::uuid)::text, true);
select lives_ok($$ select public.stop_match_run(current_setting('t.gig2')::uuid) $$, 'the client stops the run');
reset role;
select is((select status::text from public.invitations where id = current_setting('t.i2')::uuid), 'withdrawn',
  'stopping withdraws the pending invitation (OQ-5)');
select is(pg_temp.run_status(current_setting('t.gig2')::uuid) || '|' || pg_temp.mode(current_setting('t.gig2')::uuid),
  'stopped|manual', 'the run is stopped and the gig manual again');

update public.app_config set value = '1' where key = 'auto_match_max_attempts';
select tests.authenticate_as('acli');
select set_config('t.gig3', pg_temp.gig()::text, true);
select public.start_match_run(current_setting('t.gig3')::uuid, pg_temp.snapshot(current_setting('t.w1')::uuid, current_setting('t.w2')::uuid));
reset role;
update public.app_config set value = '5' where key = 'auto_match_max_attempts';
select tests.authenticate_as('aw1');
select public.respond_invitation(pg_temp.pending_inv(current_setting('t.gig3')::uuid), false);
reset role;
select is(pg_temp.run_status(current_setting('t.gig3')::uuid), 'exhausted',
  'the run ends after its snapshotted maximum attempts');

select tests.authenticate_as('acli');
select set_config('t.gig4', pg_temp.gig()::text, true);
select public.start_match_run(current_setting('t.gig4')::uuid, pg_temp.snapshot(current_setting('t.w2')::uuid));
select set_config('t.i4', pg_temp.pending_inv(current_setting('t.gig4')::uuid)::text, true);
reset role;
select tests.authenticate_as('aw2');
select public.respond_invitation(current_setting('t.i4')::uuid, true);
select public.propose_terms(current_setting('t.i4')::uuid, 'Memotret dua puluh produk untuk katalog toko daring.', null,
  'fixed', 140000, null, now() + interval '3 days', null);
reset role;
select tests.authenticate_as('acli');
select public.confirm_terms(current_setting('t.i4')::uuid, 1);
reset role;
select is(pg_temp.run_status(current_setting('t.gig4')::uuid), 'succeeded', 'agreed terms complete the run');

select tests.authenticate_as('acli');
select set_config('t.gig5', pg_temp.gig()::text, true);
select public.start_match_run(current_setting('t.gig5')::uuid, pg_temp.snapshot(current_setting('t.w3')::uuid));
select public.set_gig_status(current_setting('t.gig5')::uuid, 'cancelled', 'changed_plans');
reset role;
select is(pg_temp.run_status(current_setting('t.gig5')::uuid), 'cancelled', 'cancelling the gig cancels the run');

-- A manual invitation blocks starting a run (OQ-4).
select tests.authenticate_as('acli');
select set_config('t.gig6', pg_temp.gig()::text, true);
select public.create_invitation(current_setting('t.gig6')::uuid, current_setting('t.w1')::uuid);
select throws_ok($$ select public.start_match_run(current_setting('t.gig6')::uuid, pg_temp.snapshot(current_setting('t.w2')::uuid)) $$,
  'QJ409', 'INVITATIONS_ACTIVE', 'a run cannot start while manual invitations are out (OQ-4)');
reset role;

-- ---------------------------------------------------------------------------
-- Anti-spam and probing (security review)
-- ---------------------------------------------------------------------------
-- gig2's run was stopped: aw1's invitation was withdrawn. A new run on the same
-- gig skips aw1 (cooldown) and invites aw2.
select tests.authenticate_as('acli');
select public.start_match_run(current_setting('t.gig2')::uuid, pg_temp.snapshot(current_setting('t.w1')::uuid, current_setting('t.w2')::uuid));
reset role;
select is(pg_temp.pending_of(current_setting('t.gig2')::uuid), current_setting('t.w2')::uuid,
  'a restarted run skips a worker still in the re-invite cooldown');
-- Withdrawing the run's invitation by hand moves the run on.
select tests.authenticate_as('acli');
select public.withdraw_invitation(pg_temp.pending_inv(current_setting('t.gig2')::uuid));
reset role;
select is(pg_temp.run_status(current_setting('t.gig2')::uuid), 'exhausted',
  'a manual withdrawal advances the run (here: nobody left)');

-- Probing with ineligible ids costs ineligible attempts and starts nothing.
update public.app_config set value = '1' where key = 'invitation_ineligible_per_hour';
select tests.authenticate_as('acli');
select set_config('t.gig7', pg_temp.gig()::text, true);
select is(public.start_match_run(current_setting('t.gig7')::uuid, pg_temp.snapshot(current_setting('t.wx')::uuid)), null,
  'a snapshot of only ineligible ids starts no run');
select is(pg_temp.run_status(current_setting('t.gig7')::uuid), null, 'nothing was created');
reset role;
update public.app_config set value = '10' where key = 'invitation_ineligible_per_hour';

-- A suspended client's run is cancelled at its next step.
select tests.authenticate_as('acli');
-- (aw1 already had 3 automatic invitations from this client today: the daily
-- cap skips them, so aw3 is invited.)
select public.start_match_run(current_setting('t.gig7')::uuid, pg_temp.snapshot(current_setting('t.w1')::uuid, current_setting('t.w3')::uuid));
reset role;
select is(pg_temp.pending_of(current_setting('t.gig7')::uuid), current_setting('t.w3')::uuid,
  'at most 3 automatic invitations per worker per client per day');
update public.profiles set status = 'suspended' where id = current_setting('t.cli')::uuid;
select tests.authenticate_as('aw3');
select public.respond_invitation(pg_temp.pending_inv(current_setting('t.gig7')::uuid), false);
reset role;
select is(pg_temp.run_status(current_setting('t.gig7')::uuid), 'cancelled', 'runs end with their client''s account');
update public.profiles set status = 'active' where id = current_setting('t.cli')::uuid;

-- ---------------------------------------------------------------------------
-- Due work: expired gigs, and the schedule
-- ---------------------------------------------------------------------------
update public.gig_requests set deadline_at = now() - interval '1 minute' where id = current_setting('t.gig6')::uuid;
select ok((private.process_due_work() ->> 'expired_gigs')::int >= 1, 'due work expires gigs past their date (OQ-12)');
select is((select status::text from public.gig_requests where id = current_setting('t.gig6')::uuid), 'expired',
  'the gig is recorded as expired');
select is((select status::text from public.invitations where gig_id = current_setting('t.gig6')::uuid), 'closed',
  'and its open invitation closes');
select is((select private.process_due_work() ->> 'expired_gigs'), '0', 'due work is idempotent');
select ok(exists (select 1 from cron.job where jobname = 'qerjaan-process-due-work' and schedule = '* * * * *'),
  'due work is scheduled every minute');
select ok(not has_function_privilege('authenticated', 'private.process_due_work()', 'execute'),
  'users cannot run due work');
select ok(not has_schema_privilege('authenticated', 'cron', 'usage') and not has_schema_privilege('anon', 'cron', 'usage'),
  'API roles cannot use the scheduler''s schema');

select * from finish();
rollback;
