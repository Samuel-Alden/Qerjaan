-- OQ-23: the default timezone is WITA (Asia/Makassar).
begin;
select plan(3);

select col_default_is(
  'public', 'profiles', 'timezone', 'Asia/Makassar'::text,
  'profiles.timezone defaults to WITA'
);

select tests.create_user('wita');
select tests.authenticate_as('wita');
select lives_ok(
  $$ select public.complete_onboarding('individual', 'Wita', '  ', true, true, false) $$,
  'onboarding without a timezone succeeds'
);
select is(
  (select timezone from public.get_my_profile()),
  'Asia/Makassar',
  'an empty timezone falls back to WITA'
);
reset role;

select * from finish();
rollback;
