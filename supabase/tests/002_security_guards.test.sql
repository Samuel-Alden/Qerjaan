-- M2: guard tests that protect every later migration.
--
-- These run on every PR. When a later milestone adds a table or a function,
-- these tests fail unless it follows the security rules in
-- docs/SECURITY_AND_PRIVACY.md. Extend the allowlists deliberately, in review.
begin;
select plan(10);

-- 1. Every table in the exposed `public` schema has RLS enabled.
select is_empty(
  $$
    select c.relname::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
  $$,
  'every table in public has row level security enabled'
);

-- 2. Every table in `private` also has RLS enabled (defense in depth).
select is_empty(
  $$
    select c.relname::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'private'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
  $$,
  'every table in private has row level security enabled'
);

-- 3. No function in public/private is executable by anon (directly or via PUBLIC).
select is_empty(
  $$
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and has_function_privilege('anon', p.oid, 'execute')
  $$,
  'no public/private function is executable by anon'
);

-- 4. authenticated may execute only allowlisted functions.
select set_eq(
  $$
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and has_function_privilege('authenticated', p.oid, 'execute')
  $$,
  array[
    'private.is_moderator()',
    'private.is_admin()'
  ],
  'authenticated can execute exactly the allowlisted functions'
);

-- 5. SECURITY DEFINER functions pin an empty search_path.
select is_empty(
  $$
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.prosecdef
      and not coalesce(p.proconfig @> array['search_path=""'], false)
  $$,
  'every SECURITY DEFINER function sets search_path to empty'
);

-- 6. Views bypass RLS unless they run as the invoker. Public read models that
--    deliberately run as owner (e.g. public_profiles, DATA_MODEL §4) must be
--    added to this allowlist in review, with an explicit column list.
select set_eq(
  $$
    select c.oid::regclass::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private')
      and c.relkind in ('v', 'm')
      and not coalesce(c.reloptions @> array['security_invoker=true'], false)
  $$,
  array[]::text[],
  'every view runs with security_invoker unless allowlisted'
);

-- 7. anon has no table privileges in public/private (allowlist grows only by review).
select set_eq(
  $$
    select distinct c.oid::regclass::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private')
      and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger')
  $$,
  array[]::text[],
  'anon has no privileges on any table or view unless allowlisted'
);

-- 8-10. Fail-closed defaults: brand-new objects in public grant nothing to the API roles.
create table public.__default_privilege_probe (id int);
create sequence public.__default_privilege_probe_seq;

select ok(
  not has_sequence_privilege('authenticated', 'public.__default_privilege_probe_seq', 'usage,select,update')
    and not has_sequence_privilege('anon', 'public.__default_privilege_probe_seq', 'usage,select,update'),
  'a new public sequence grants nothing to anon or authenticated by default'
);

select ok(
  not has_table_privilege('anon', 'public.__default_privilege_probe', 'select,insert,update,delete'),
  'a new public table grants nothing to anon by default'
);
select ok(
  not has_table_privilege('authenticated', 'public.__default_privilege_probe', 'select,insert,update,delete'),
  'a new public table grants nothing to authenticated by default'
);

select * from finish();
rollback;
