-- M3 PR B: profiles, private data, business details, onboarding RPC.
-- RLS matrix rows: profiles, profile_private, business_details (SECURITY_AND_PRIVACY §4).
begin;
select plan(61);

select tests.create_user('alice');
select tests.create_user('bob');
select tests.create_user('carol');          -- never confirms her email
select tests.create_user('dave');           -- confirmed, never onboards
select tests.create_user('mod');
update auth.users set email_confirmed_at = null where id = tests.get_user_id('carol');
insert into public.staff_roles (user_id, role) values (tests.get_user_id('mod'), 'moderator');

-- ---------------------------------------------------------------------------
-- Onboarding: rejection paths
-- ---------------------------------------------------------------------------
select tests.authenticate_as_anon();
select throws_ok(
  $$ select public.complete_onboarding('individual', 'Anon', 'Asia/Makassar', true, true, false) $$,
  '42501', null,
  'anon cannot onboard'
);
reset role;

select tests.authenticate_as('carol');
select throws_ok(
  $$ select public.complete_onboarding('individual', 'Carol', 'Asia/Makassar', true, true, false) $$,
  'QJ403', 'EMAIL_NOT_CONFIRMED',
  'an unconfirmed email cannot onboard (PRD-4)'
);
reset role;

select tests.authenticate_as('alice');
select throws_ok(
  $$ select public.complete_onboarding('individual', 'Alice', 'Asia/Makassar', false, true, true) $$,
  'QJ422', 'AGE_ATTESTATION_REQUIRED',
  'onboarding requires the 18+ attestation'
);
select throws_ok(
  $$ select public.complete_onboarding('individual', 'Alice', 'Asia/Makassar', null, true, true) $$,
  'QJ422', 'AGE_ATTESTATION_REQUIRED',
  'a missing attestation is treated as no attestation'
);
select throws_ok(
  $$ select public.complete_onboarding('individual', ' A ', 'Asia/Makassar', true, true, true) $$,
  '22023', 'INVALID_DISPLAY_NAME',
  'a display name shorter than 2 characters is rejected'
);
select throws_ok(
  $$ select public.complete_onboarding('individual', 'Alice', 'Mars/Olympus', true, true, true) $$,
  '22023', 'INVALID_TIMEZONE',
  'an unknown timezone is rejected'
);

-- ---------------------------------------------------------------------------
-- Onboarding: success and one-profile rule
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.complete_onboarding('individual', '  Alice  ', 'Asia/Makassar', true, true, true) $$,
  'a confirmed adult can onboard as an individual'
);
select throws_ok(
  $$ select public.complete_onboarding('business', 'Alice Lagi', 'Asia/Makassar', true, false, true) $$,
  'QJ409', 'ALREADY_ONBOARDED',
  'a user can onboard only once (one profile per user; account type is fixed, OQ-18)'
);
select is(
  (select display_name from public.get_my_profile()),
  'Alice',
  'the display name is trimmed'
);
select is(
  (select count(*)::int from public.profile_private),
  1,
  'the onboarding user can read their own private row'
);
select is(
  (select age_policy_version from public.profile_private),
  '18plus-v1',
  'the attestation records the age policy version'
);
reset role;

select tests.authenticate_as('bob');
select lives_ok(
  $$ select public.complete_onboarding('business', 'Toko Bob', 'Asia/Makassar', true, true, true) $$,
  'a confirmed adult can onboard as a business'
);
select is(
  (select business_verification_state::text from public.get_my_profile()),
  'unverified',
  'a new business starts unverified'
);
reset role;

select is(
  (select count(*)::int from public.business_details b
   join public.profiles p on p.id = b.profile_id where p.display_name = 'Alice'),
  0,
  'individuals have no business details row'
);
select is(
  (select contact_verified_at from public.profiles where display_name = 'Alice'),
  (select email_confirmed_at from auth.users where id = tests.get_user_id('alice')),
  'contact_verified_at is copied from the confirmed email'
);
select is(
  (select timezone from public.profiles where display_name = 'Alice'),
  'Asia/Makassar',
  'the chosen timezone is stored'
);

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------
select tests.authenticate_as_anon();
select is(
  (select count(*)::int from public.public_profiles where display_name in ('Alice', 'Toko Bob')),
  2,
  'anon sees active profiles through public_profiles'
);
select is(
  (select business_verification_state::text from public.public_profiles where display_name = 'Toko Bob'),
  'unverified',
  'the public view shows the business verification state'
);
select throws_ok(
  $$ select owner_user_id from public.profiles $$,
  '42501', null,
  'anon cannot read owner_user_id'
);
select throws_ok(
  $$ select * from public.profile_private $$,
  '42501', null,
  'anon cannot read private profile data'
);
select throws_ok(
  $$ select * from public.get_my_profile() $$,
  '42501', null,
  'anon cannot call get_my_profile'
);
reset role;

select tests.authenticate_as('bob');
select throws_ok(
  $$ select owner_user_id from public.profiles $$,
  '42501', null,
  'signed-in users cannot read owner_user_id either'
);
select is(
  (select count(*)::int from public.profile_private),
  1,
  'a user sees only their own private row'
);
select is(
  (select display_name from public.get_my_profile()),
  'Toko Bob',
  'get_my_profile returns the caller''s own profile'
);
reset role;

select tests.authenticate_as('dave');
select is_empty(
  $$ select * from public.get_my_profile() $$,
  'get_my_profile returns no row before onboarding'
);
reset role;

select columns_are(
  'public', 'public_profiles',
  array[
    'id', 'account_type', 'display_name', 'bio', 'avatar_path', 'area_label',
    'is_client_enabled', 'is_worker_enabled', 'is_contact_verified',
    'business_verification_state', 'completed_engagements_count', 'member_since'
  ],
  'public_profiles exposes exactly the public columns'
);

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------
select tests.authenticate_as('alice');
select lives_ok(
  $$ update public.profiles set display_name = 'Alice B', bio = 'Fotografer', is_client_enabled = false
     where display_name = 'Alice' $$,
  'a user can edit their own name, bio and capabilities'
);
select is(
  (select display_name || '|' || bio || '|' || is_client_enabled::text from public.get_my_profile()),
  'Alice B|Fotografer|false',
  'the edits were saved'
);
select throws_ok(
  $$ update public.profiles set status = 'active' where display_name = 'Alice B' $$,
  '42501', null,
  'a user cannot change their status'
);
select throws_ok(
  $$ update public.profiles set account_type = 'business' where display_name = 'Alice B' $$,
  '42501', null,
  'a user cannot change their account type (OQ-18)'
);
select throws_ok(
  $$ update public.profiles set contact_verified_at = now() where display_name = 'Alice B' $$,
  '42501', null,
  'a user cannot mark themselves as verified'
);
select throws_ok(
  $$ update public.profiles set completed_engagements_count = 99 where display_name = 'Alice B' $$,
  '42501', null,
  'a user cannot change their completed-engagement count'
);
select throws_ok(
  $$ insert into public.profiles (owner_user_id, account_type, display_name)
     values (auth.uid(), 'individual', 'Second') $$,
  '42501', null,
  'a user cannot insert profiles directly'
);
select throws_ok(
  $$ delete from public.profiles where display_name = 'Alice B' $$,
  '42501', null,
  'a user cannot delete a profile'
);
select throws_ok(
  $$ update public.profile_private set age_attested_at = now() $$,
  '42501', null,
  'a user cannot rewrite their age attestation'
);
reset role;

select tests.authenticate_as('bob');
update public.profiles set display_name = 'Hacked' where display_name = 'Alice B';
reset role;
select is(
  (select display_name from public.profiles where id = (select id from public.profiles where owner_user_id = tests.get_user_id('alice'))),
  'Alice B',
  'a user cannot edit someone else''s profile (RLS: 0 rows)'
);

select tests.authenticate_as('bob');
select throws_ok(
  $$ update public.business_details set verification_state = 'verified', verified_at = now() $$,
  '42501', null,
  'a business cannot verify itself'
);
reset role;

-- ---------------------------------------------------------------------------
-- Suspension and moderators
-- ---------------------------------------------------------------------------
update public.profiles set status = 'suspended' where owner_user_id = tests.get_user_id('alice');

select tests.authenticate_as_anon();
select is(
  (select count(*)::int from public.public_profiles where display_name = 'Alice B'),
  0,
  'a suspended profile disappears from public view'
);
reset role;

select tests.authenticate_as('alice');
select is(
  (select status::text from public.get_my_profile()),
  'suspended',
  'a suspended user can still see their own profile and status'
);
update public.profiles set display_name = 'Evading' where display_name = 'Alice B';
reset role;
select is(
  (select display_name from public.profiles where owner_user_id = tests.get_user_id('alice')),
  'Alice B',
  'a suspended user cannot edit their profile'
);

select tests.authenticate_as('mod', null, 'aal2');
select is(
  (select count(*)::int from public.profiles where display_name = 'Alice B'),
  1,
  'a moderator can see suspended profiles'
);
select is(
  (select count(*)::int from public.profile_private),
  0,
  'a moderator cannot read private profile data through the API'
);
reset role;

-- ---------------------------------------------------------------------------
-- Contact verification follows Supabase Auth
-- ---------------------------------------------------------------------------
update auth.users set email_confirmed_at = '2026-01-02 03:04:05+00'
where id = tests.get_user_id('bob');
select is(
  (select contact_verified_at from public.profiles where owner_user_id = tests.get_user_id('bob')),
  '2026-01-02 03:04:05+00'::timestamptz,
  'contact_verified_at follows auth email confirmation'
);

-- Direct inserts by the owner role still respect the checks.
select throws_ok(
  $$ insert into public.business_details (profile_id)
     values ((select id from public.profiles where display_name = 'Toko Bob')) $$,
  '23505', null,
  'a profile has at most one business details row'
);
select throws_ok(
  $$ update public.business_details set verification_state = 'verified'
     where profile_id = (select id from public.profiles where display_name = 'Toko Bob') $$,
  '23514', null,
  'verified requires a verified_at timestamp'
);

-- ---------------------------------------------------------------------------
-- Security review follow-ups (M1, L1, L2, L6)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.business_details (profile_id)
     values ((select id from public.profiles where owner_user_id = tests.get_user_id('alice'))) $$,
  '22023', 'NOT_A_BUSINESS_PROFILE',
  'business details cannot be attached to an individual profile'
);
select is(
  (select member_since from public.profiles where display_name = 'Toko Bob'),
  (select date_trunc('month', created_at at time zone 'UTC') at time zone 'UTC'
   from public.profiles where display_name = 'Toko Bob'),
  'member_since is the start of the UTC month the profile was created'
);
select ok(
  (select is_contact_verified from public.profiles where display_name = 'Toko Bob'),
  'is_contact_verified follows contact_verified_at'
);

select tests.authenticate_as_anon();
select throws_ok(
  $$ select contact_verified_at from public.profiles $$,
  '42501', null,
  'anon cannot read the exact email confirmation time'
);
select throws_ok(
  $$ select created_at from public.profiles $$,
  '42501', null,
  'anon cannot read the exact signup time'
);
select throws_ok(
  $$ select timezone from public.profiles $$,
  '42501', null,
  'anon cannot read a profile''s timezone'
);
select throws_ok(
  $$ select verification_method from public.business_details $$,
  '42501', null,
  'anon cannot read how a business was verified'
);
reset role;

select tests.authenticate_as('dave');
select throws_ok(
  $$ select created_at from public.profiles $$,
  '42501', null,
  'another signed-in user cannot read the exact signup time either'
);
select is(
  (select count(*)::int from public.get_my_profile()),
  0,
  'get_my_profile returns nothing for a user without a profile'
);
select is(
  (select count(*)::int from public.profile_private),
  0,
  'a user cannot read anyone else''s private profile data'
);
reset role;

select tests.authenticate_as('bob');
select throws_ok(
  $$ insert into public.profile_private (profile_id, age_attested_at, age_policy_version)
     values ((select id from public.profiles where display_name = 'Toko Bob'), now(), '18plus-v1') $$,
  '42501', null,
  'a user cannot write private profile data directly'
);
select throws_ok(
  $$ delete from public.business_details $$,
  '42501', null,
  'a user cannot delete business details'
);
select throws_ok(
  $$ delete from public.profiles $$,
  '42501', null,
  'a user cannot delete profiles directly'
);
reset role;

select tests.authenticate_as('mod', null, 'aal2');
select throws_ok(
  $$ update public.profiles set status = 'active' where display_name = 'Alice B' $$,
  '42501', null,
  'a moderator cannot change a profile status through the API'
);
reset role;

-- A deactivated business disappears from public view, its badge row too.
select set_config('tests.bob_profile_id',
  (select id::text from public.profiles where display_name = 'Toko Bob'), true);
update public.profiles set status = 'deactivated' where display_name = 'Toko Bob';
select tests.authenticate_as_anon();
select is(
  (select count(*)::int from public.public_profiles where display_name = 'Toko Bob'),
  0,
  'a deactivated profile disappears from public view'
);
select is(
  (select count(*)::int from public.business_details
   where profile_id = current_setting('tests.bob_profile_id')::uuid),
  0,
  'business details of hidden profiles are hidden too'
);
reset role;

select * from finish();
rollback;
