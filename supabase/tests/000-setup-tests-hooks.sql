-- Test helpers for pgTAP database tests. Runs first (files run in name order).
--
-- This file intentionally COMMITS: it creates the `tests` schema of helper
-- functions in the local/CI database only. It is never part of a migration,
-- so it can never reach staging or production.
--
-- Usage inside a test (each test file wraps itself in BEGIN ... ROLLBACK):
--   select tests.create_user('alice');                  -- returns the user's uuid
--   select tests.authenticate_as('alice');              -- act as that signed-in user
--   select tests.authenticate_as('mallory', '{"role":"moderator"}'); -- with spoofed user_metadata
--   select tests.authenticate_as_anon();                -- act as a signed-out visitor
--   reset role;                                         -- back to the postgres superuser

create schema if not exists tests;

-- Only the postgres role (the test runner) may use these helpers; tests call
-- them before switching role. Never run `supabase test db --remote`: this file
-- would install a function that can create auth users on that database.
revoke all on schema tests from public, anon, authenticated;

create or replace function tests.create_user(
  p_identifier text,
  p_user_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    raw_app_meta_data, raw_user_meta_data, email_confirmed_at, created_at, updated_at
  ) values (
    v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    p_identifier || '@test.invalid', '',
    '{"provider":"email","providers":["email"]}'::jsonb, p_user_metadata,
    now(), now(), now()
  );
  return v_id;
end;
$$;

create or replace function tests.get_user_id(p_identifier text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from auth.users where email = p_identifier || '@test.invalid';
$$;

-- Switches the current transaction to the `authenticated` role with JWT claims
-- for the given test user. Extra user_metadata is merged into the claims, which
-- is how a malicious client would try to spoof a role.
-- p_aal: 'aal2' simulates a two-factor session (staff rights need it, OQ-22).
drop function if exists tests.authenticate_as(text, jsonb);
create or replace function tests.authenticate_as(
  p_identifier text,
  p_user_metadata jsonb default null,
  p_aal text default 'aal1'
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid := tests.get_user_id(p_identifier);
begin
  if v_id is null then
    raise exception 'tests.authenticate_as: unknown test user %', p_identifier;
  end if;
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', v_id,
      'role', 'authenticated',
      'aud', 'authenticated',
      'email', p_identifier || '@test.invalid',
      'aal', coalesce(p_aal, 'aal1'),
      'user_metadata', coalesce(p_user_metadata, '{}'::jsonb)
    )::text,
    true
  );
end;
$$;

create or replace function tests.authenticate_as_anon()
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end;
$$;

revoke all on all functions in schema tests from public, anon, authenticated;

-- pg_prove needs at least one assertion per file.
begin;
select plan(1);
select ok(true, 'test helpers installed');
select * from finish();
rollback;
