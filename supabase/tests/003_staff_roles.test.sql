-- M2: staff roles and moderator checks (ADR-11; SECURITY_AND_PRIVACY.md T6).
begin;
select plan(18);

select tests.create_user('alice');
select tests.create_user('mod');
select tests.create_user('admin');
select tests.create_user('mallory', '{"role":"moderator","is_moderator":true}');

insert into public.staff_roles (user_id, role) values
  (tests.get_user_id('mod'), 'moderator'),
  (tests.get_user_id('admin'), 'admin');

-- Regular user
select tests.authenticate_as('alice');
select is(private.is_moderator(), false, 'a regular user is not a moderator');
select is(private.is_admin(), false, 'a regular user is not an admin');
select is((select count(*) from public.staff_roles)::int, 0, 'a regular user sees no staff rows');
select throws_ok(
  $$ insert into public.staff_roles (user_id, role) values (auth.uid(), 'moderator') $$,
  '42501', null,
  'a regular user cannot grant themselves a staff role'
);
select throws_ok(
  $$ update public.staff_roles set role = 'admin' $$,
  '42501', null,
  'a regular user cannot update staff rows'
);
select throws_ok(
  $$ delete from public.staff_roles $$,
  '42501', null,
  'a regular user cannot delete staff rows'
);
reset role;

-- Spoofed JWT user_metadata grants nothing
select tests.authenticate_as('mallory', '{"role":"moderator","is_moderator":true}');
select is(private.is_moderator(), false, 'user_metadata claiming moderator does not grant moderator rights');
reset role;

-- OQ-22: without a two-factor session staff have no rights.
select tests.authenticate_as('mod');
select is(private.is_moderator(), false, 'a moderator without two-factor has no moderator rights');
reset role;
select tests.authenticate_as('admin');
select is(private.is_admin(), false, 'nor does an admin');
select ok(public.am_i_staff(), 'but they can tell they hold a staff role (to set up two-factor)');
reset role;
select tests.authenticate_as('alice', null, 'aal2');
select is(private.is_moderator(), false, 'two-factor alone grants nothing');
select ok(not public.am_i_staff(), 'and a regular user is not staff');
reset role;

-- Moderator
select tests.authenticate_as('mod', null, 'aal2');
select is(private.is_moderator(), true, 'a moderator is recognised');
select is(private.is_admin(), false, 'a moderator is not an admin');
select is((select count(*) from public.staff_roles)::int, 1, 'a moderator sees only their own staff row');
reset role;

-- Admin counts as moderator
select tests.authenticate_as('admin', null, 'aal2');
select ok(private.is_moderator() and private.is_admin(), 'an admin is both admin and moderator');
reset role;

-- Signed-out visitor
select tests.authenticate_as_anon();
select throws_ok(
  $$ select count(*) from public.staff_roles $$,
  '42501', null,
  'anon cannot read staff roles'
);
select throws_ok(
  $$ select private.is_moderator() $$,
  '42501', null,
  'anon cannot call private helper functions'
);
reset role;

select * from finish();
rollback;
