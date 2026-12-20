-- M17: reviews (ENG-06, OQ-10).
begin;
select plan(33);

select set_config('t.digital', (select id::text from public.categories where slug = 'digital-kreatif'), true);
select set_config('t.foto', (select id::text from public.skills where slug = 'fotografi'), true);

create function pg_temp.worker(p_user text)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  perform tests.create_user(p_user);
  perform tests.authenticate_as(p_user);
  perform public.complete_onboarding('individual', 'R ' || p_user, null, true, false, true);
  perform public.set_my_skills(array[current_setting('t.foto')::uuid]);
  select id into v_id from public.profiles where display_name = 'R ' || p_user;
  reset role;
  return v_id;
end $$;

-- A confirmed remote engagement between 'rcli' and a worker.
create function pg_temp.engagement(p_worker text, p_worker_id uuid)
returns uuid language plpgsql as $$
declare v_gig uuid; v_inv uuid; v_eng uuid;
begin
  perform tests.authenticate_as('rcli');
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
  perform tests.authenticate_as('rcli');
  v_eng := public.confirm_terms(v_inv, 1);
  reset role;
  return v_eng;
end $$;

-- Completes an engagement (worker starts and submits, client confirms).
create function pg_temp.complete(p_worker text, p_eng uuid)
returns void language plpgsql as $$
begin
  perform tests.authenticate_as(p_worker);
  perform public.transition_engagement(p_eng, 'start');
  perform public.transition_engagement(p_eng, 'submit_completion');
  reset role;
  perform tests.authenticate_as('rcli');
  perform public.transition_engagement(p_eng, 'confirm_completion');
  reset role;
end $$;

select tests.create_user('rcli');
select tests.authenticate_as('rcli');
select public.complete_onboarding('individual', 'R rcli', null, true, true, false);
reset role;
select set_config('t.cli', (select id::text from public.profiles where display_name = 'R rcli'), true);
select tests.create_user('rout');
select tests.authenticate_as('rout');
select public.complete_onboarding('individual', 'R rout', null, true, true, false);
reset role;
select set_config('t.w1', pg_temp.worker('rw1')::text, true);
select set_config('t.w2', pg_temp.worker('rw2')::text, true);
select set_config('t.w3', pg_temp.worker('rw3')::text, true);

select set_config('t.e1', pg_temp.engagement('rw1', current_setting('t.w1')::uuid)::text, true);

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------
select tests.authenticate_as('rcli');
select throws_ok($$ select public.submit_review(current_setting('t.e1')::uuid, 5) $$, 'QJ409', 'NOT_COMPLETED',
  'reviews only after completion (ENG-06)');
reset role;
select pg_temp.complete('rw1', current_setting('t.e1')::uuid);
select is((select count(*)::int from public.notifications where type = 'review_requested'
  and engagement_id = current_setting('t.e1')::uuid), 2, 'both parties are asked to review');

select tests.authenticate_as('rout');
select throws_ok($$ select public.submit_review(current_setting('t.e1')::uuid, 5) $$, 'P0002', 'ENGAGEMENT_NOT_FOUND',
  'outsiders cannot review');
reset role;
select tests.authenticate_as('rcli');
select throws_ok($$ select public.submit_review(current_setting('t.e1')::uuid, 0) $$, '22023', 'INVALID_RATING', 'ratings are 1 to 5');
select throws_ok($$ select public.submit_review(current_setting('t.e1')::uuid, 6) $$, '22023', 'INVALID_RATING', 'not 6');
select throws_ok($$ select public.submit_review(current_setting('t.e1')::uuid, 4, e'Bagus\u202e') $$, '22023', 'INVALID_REVIEW',
  'review text rejects direction characters');
select lives_ok($$ select public.submit_review(current_setting('t.e1')::uuid, 5, 'Rapi dan tepat waktu.') $$, 'the client reviews the worker');
select throws_ok($$ select public.submit_review(current_setting('t.e1')::uuid, 4) $$, 'QJ409', 'REVIEW_EXISTS',
  'one review per party, not editable (OQ-10)');
select is((select my_rating || '|' || my_revealed::text || '|' || coalesce(other_rating::text, '-')
  from public.get_engagement_reviews(current_setting('t.e1')::uuid)), '5|false|-',
  'the reviewer sees their own review, still hidden');
select throws_ok($$ select count(*) from public.reviews $$, '42501', null, 'no direct reads of reviews');
reset role;

-- Hidden until both have reviewed.
select tests.authenticate_as_anon();
select is((select count(*)::int from public.get_profile_reviews(current_setting('t.w1')::uuid, 'worker')), 0,
  'a single review is not public yet (simultaneous reveal)');
select is((select count(*)::int from public.get_rating_summaries(array[current_setting('t.w1')::uuid], 'worker')), 0,
  'and does not count in the summary');
reset role;
select tests.authenticate_as('rw1');
select is((select coalesce(other_rating::text, '-') from public.get_engagement_reviews(current_setting('t.e1')::uuid)), '-',
  'the other party cannot read it before writing their own');
select ok((select can_review from public.get_engagement_reviews(current_setting('t.e1')::uuid)), 'the worker can still review');
select lives_ok($$ select public.submit_review(current_setting('t.e1')::uuid, 4) $$, 'the worker reviews the client');
select is((select other_rating || '|' || other_body || '|' || my_revealed::text
  from public.get_engagement_reviews(current_setting('t.e1')::uuid)), '5|Rapi dan tepat waktu.|true',
  'when both have reviewed, both are revealed');
reset role;
select is((select count(*)::int from public.notifications where type = 'review_revealed'
  and engagement_id = current_setting('t.e1')::uuid), 2, 'each reviewee hears their review is public');

-- Public, per role.
select tests.authenticate_as_anon();
select is((select rating || '|' || body || '|' || reviewer_display_name from public.get_profile_reviews(current_setting('t.w1')::uuid, 'worker')),
  '5|Rapi dan tepat waktu.|R rcli', 'anyone reads a worker''s revealed reviews');
select is((select review_count || '|' || rating_sum from public.get_rating_summaries(array[current_setting('t.cli')::uuid], 'client')),
  '1|4', 'clients are rated as clients');
select is((select count(*)::int from public.get_profile_reviews(current_setting('t.cli')::uuid, 'worker')), 0,
  'and not mixed with a worker role');
select throws_ok($$ select * from public.get_profile_reviews(current_setting('t.w1')::uuid, 'admin') $$, '22023', 'INVALID_ARGUMENT',
  'only the worker and client roles exist');
reset role;

-- ---------------------------------------------------------------------------
-- The 14-day window
-- ---------------------------------------------------------------------------
select set_config('t.e2', pg_temp.engagement('rw2', current_setting('t.w2')::uuid)::text, true);
select pg_temp.complete('rw2', current_setting('t.e2')::uuid);
select tests.authenticate_as('rcli');
select public.submit_review(current_setting('t.e2')::uuid, 3, 'Cukup baik.');
reset role;
update public.engagements set completed_at = now() - interval '15 days' where id = current_setting('t.e2')::uuid;
select tests.authenticate_as('rw2');
select throws_ok($$ select public.submit_review(current_setting('t.e2')::uuid, 5) $$, 'QJ409', 'REVIEW_WINDOW_CLOSED',
  'reviews close 14 days after completion');
select ok(not (select can_review from public.get_engagement_reviews(current_setting('t.e2')::uuid)), 'and the form is gone');
reset role;
select tests.authenticate_as_anon();
select is((select count(*)::int from public.get_profile_reviews(current_setting('t.w2')::uuid, 'worker')), 1,
  'a lone review is public once the window ended');
reset role;
select lives_ok($$ select private.process_due_work() $$, 'due work runs');
select ok((select revealed_at is not null from public.reviews where engagement_id = current_setting('t.e2')::uuid),
  'and records the reveal');

-- ---------------------------------------------------------------------------
-- Moderation-hidden reviews and blocks
-- ---------------------------------------------------------------------------
update public.reviews set is_hidden = true where engagement_id = current_setting('t.e2')::uuid;
select tests.authenticate_as_anon();
select is((select count(*)::int from public.get_rating_summaries(array[current_setting('t.w2')::uuid], 'worker')), 0,
  'hidden reviews are left out of the summary');
reset role;

select set_config('t.e3', pg_temp.engagement('rw3', current_setting('t.w3')::uuid)::text, true);
select pg_temp.complete('rw3', current_setting('t.e3')::uuid);
select tests.authenticate_as('rcli');
select public.submit_review(current_setting('t.e3')::uuid, 4);
reset role;
select tests.authenticate_as('rw3');
select public.submit_review(current_setting('t.e3')::uuid, 5);
reset role;
select tests.authenticate_as('rw3');
select public.block_profile((select id from public.profiles where display_name = 'R rout'));
reset role;
select tests.authenticate_as('rout');
select is((select count(*)::int from public.get_profile_reviews(current_setting('t.w3')::uuid, 'worker')), 0,
  'a signed-in viewer blocked with the profile sees no reviews (like the profile)');
reset role;
select tests.authenticate_as_anon();
select is((select count(*)::int from public.get_profile_reviews(current_setting('t.w3')::uuid, 'worker')), 1,
  'signed-out visitors still see them');
reset role;
select tests.authenticate_as('rout');
select is((select count(*)::int from public.get_rating_summaries(array[current_setting('t.w3')::uuid], 'worker')), 0,
  'nor does the summary count them for the blocked viewer (no block oracle)');
reset role;
-- A blocker's own reviews disappear for the person they blocked, list and summary.
select tests.authenticate_as('rcli');
select public.block_profile((select id from public.profiles where display_name = 'R rout'));
reset role;
select tests.authenticate_as('rout');
select is((select count(*)::int from public.get_profile_reviews(current_setting('t.w1')::uuid, 'worker')), 0,
  'reviews written by someone who blocked the viewer are left out');
select is((select count(*)::int from public.get_rating_summaries(array[current_setting('t.w1')::uuid], 'worker')), 0,
  'and not counted for that viewer');
reset role;
-- Whitespace-only text is refused.
select tests.authenticate_as('rcli');
select throws_ok($$ select public.submit_review(current_setting('t.e1')::uuid, 4, e'\n\n') $$, '22023', 'INVALID_REVIEW',
  'a review of only blank lines is refused');
reset role;

select * from finish();
rollback;
