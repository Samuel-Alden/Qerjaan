-- M20: app-level auth limits, callable only by the app server (service role).
-- Checking counts nothing; only attempts past the CAPTCHA are charged.
begin;
select plan(10);

select set_config('t.e', encode(extensions.digest('a@example.com', 'sha256'), 'hex'), true);
select set_config('t.i', encode(extensions.digest('203.0.113.7', 'sha256'), 'hex'), true);

select tests.authenticate_as_anon();
select throws_ok($$ select public.consume_auth_rate_limit('sign_in', current_setting('t.e'), current_setting('t.i')) $$,
  '42501', null, 'visitors cannot call the limiter');
reset role;
select tests.create_user('ar1');
select tests.authenticate_as('ar1');
select throws_ok($$ select public.consume_auth_rate_limit('sign_in', current_setting('t.e'), current_setting('t.i')) $$,
  '42501', null, 'signed-in users cannot call it either');
reset role;

set local role service_role;
select throws_ok($$ select public.consume_auth_rate_limit('sign_in', 'a@example.com', current_setting('t.i')) $$,
  '22023', 'INVALID_SUBJECT', 'raw emails are refused (hashes only)');
select throws_ok($$ select public.consume_auth_rate_limit('sign_up', null, null) $$,
  '22023', 'INVALID_SUBJECT', 'a missing IP is never "no limit"');
select throws_ok($$ select public.consume_auth_rate_limit('delete_everything', null, current_setting('t.i')) $$,
  '22023', 'INVALID_ACTION', 'unknown actions are refused');
select ok((select bool_and(public.consume_auth_rate_limit('sign_in', current_setting('t.e'), current_setting('t.i')))
  from generate_series(1, 30)), 'checking counts nothing (30 checks still pass)');
select ok((select bool_and(public.consume_auth_rate_limit('sign_in', current_setting('t.e'), current_setting('t.i'), true))
  from generate_series(1, 10)), 'ten failed sign-ins are charged');
select ok(not public.consume_auth_rate_limit('sign_in', current_setting('t.e'), current_setting('t.i')),
  'then that email is over its limit');
select ok(public.consume_auth_rate_limit('sign_in',
  encode(extensions.digest('b@example.com', 'sha256'), 'hex'), current_setting('t.i')),
  'another email from the same IP still works');
select ok(public.consume_auth_rate_limit('email', current_setting('t.e'), current_setting('t.i')),
  'reset/resend limits are separate from sign-in');
reset role;

select * from finish();
rollback;
