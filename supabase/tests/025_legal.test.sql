-- M19: acceptance of the Terms and Privacy Notice; the public policy categories.
begin;
select plan(11);

select tests.create_user('lg1');
select tests.create_user('lg2');
select tests.authenticate_as('lg1');
select public.complete_onboarding('individual', 'L lg1', null, true, true, false);
reset role;

select tests.authenticate_as('lg2');
select is((select count(*)::int from public.get_my_legal_status()), 0, 'no status before onboarding');
select throws_ok($$ select public.accept_legal_terms('2026-12-20-draft') $$, 'P0002', 'PROFILE_NOT_FOUND',
  'nothing to accept before onboarding');
reset role;

select tests.authenticate_as('lg1');
select is((select needs_acceptance from public.get_my_legal_status()), true, 'a new profile still needs to accept');
select is((select current_version from public.get_my_legal_status()), '2026-12-20-draft', 'the current version is shown');
select throws_ok($$ select public.accept_legal_terms('2026-01-01-old') $$, 'QJ409', 'LEGAL_VERSION_MISMATCH',
  'a version other than the current one is refused');
select lives_ok($$ select public.accept_legal_terms('2026-12-20-draft') $$, 'the current version is accepted');
select is((select needs_acceptance from public.get_my_legal_status()), false, 'and no longer needs acceptance');
reset role;

-- A new version asks again.
update public.app_config set value = '"2027-01-01"' where key = 'legal_version';
select tests.authenticate_as('lg1');
select is((select needs_acceptance from public.get_my_legal_status()), true, 'a new version asks again');
select is((select accepted_version from public.get_my_legal_status()), '2026-12-20-draft',
  'the earlier acceptance is kept until then');
reset role;

-- Others' acceptance is private.
select tests.authenticate_as('lg2');
select is((select count(*)::int from public.profile_private pp
  join public.profiles p on p.id = pp.profile_id where p.display_name = 'L lg1'), 0,
  'nobody reads someone else''s acceptance');
reset role;

select tests.authenticate_as_anon();
select lives_ok($$ select * from public.get_policy_categories() $$, 'anyone can read the policy categories');

reset role;
select * from finish();
rollback;
