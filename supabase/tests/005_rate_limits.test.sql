-- M2: fixed-window rate limiting (ADR-9).
begin;
select plan(12);

-- A fixed clock inside one 60-second window: 2026-12-18 10:00:00 UTC.
select lives_ok(
  $$ select private.check_rate_limit('test_bucket', 'subject-a', 3, interval '1 minute', '2026-12-18 10:00:05+00') $$,
  'attempt 1 of 3 is allowed'
);
select lives_ok(
  $$ select private.check_rate_limit('test_bucket', 'subject-a', 3, interval '1 minute', '2026-12-18 10:00:30+00') $$,
  'attempt 2 of 3 is allowed'
);
select lives_ok(
  $$ select private.check_rate_limit('test_bucket', 'subject-a', 3, interval '1 minute', '2026-12-18 10:00:59+00') $$,
  'attempt 3 of 3 is allowed'
);
select throws_ok(
  $$ select private.check_rate_limit('test_bucket', 'subject-a', 3, interval '1 minute', '2026-12-18 10:00:59+00') $$,
  'QJ429', 'RATE_LIMITED',
  'attempt 4 in the same window raises RATE_LIMITED (QJ429)'
);
select throws_ok(
  $$ select private.check_rate_limit('test_bucket', 'subject-a', 3, interval '1 minute', '2026-12-18 10:00:59+00') $$,
  'QJ429', 'RATE_LIMITED',
  'a blocked subject stays blocked for the rest of the window'
);
select is(
  (select count from private.rate_limits
   where bucket = 'test_bucket' and subject = 'subject-a'
     and window_start = '2026-12-18 10:00:00+00'),
  3,
  'a RATE_LIMITED raise does not inflate the stored count (see migration note on failed callers)'
);
select lives_ok(
  $$ select private.check_rate_limit('test_bucket', 'subject-b', 3, interval '1 minute', '2026-12-18 10:00:59+00') $$,
  'another subject has its own counter'
);
select lives_ok(
  $$ select private.check_rate_limit('other_bucket', 'subject-a', 3, interval '1 minute', '2026-12-18 10:00:59+00') $$,
  'another bucket has its own counter'
);
select lives_ok(
  $$ select private.check_rate_limit('test_bucket', 'subject-a', 3, interval '1 minute', '2026-12-18 10:01:00+00') $$,
  'the next window starts a fresh count'
);
select throws_ok(
  $$ select private.check_rate_limit('test_bucket', 'subject-a', 0, interval '1 minute') $$,
  '22023', null,
  'a limit below 1 is rejected'
);

-- Clients cannot reach the limiter or its table.
select tests.create_user('alice');
select tests.authenticate_as('alice');
select throws_ok(
  $$ select private.check_rate_limit('test_bucket', 'x', 1000, interval '1 minute') $$,
  '42501', null,
  'signed-in users cannot call the rate limiter directly'
);
select throws_ok(
  $$ delete from private.rate_limits $$,
  '42501', null,
  'signed-in users cannot read or reset rate-limit counters'
);
reset role;

select * from finish();
rollback;
