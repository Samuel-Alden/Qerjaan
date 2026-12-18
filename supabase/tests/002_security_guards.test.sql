-- M2: guard tests that protect every later migration.
--
-- These run on every PR. When a later milestone adds a table or a function,
-- these tests fail unless it follows the security rules in
-- docs/SECURITY_AND_PRIVACY.md. Extend the allowlists deliberately, in review.
begin;
select plan(12);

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
    -- M2: helpers used in RLS policies
    'private.is_moderator()',
    'private.is_admin()',
    -- M3: profiles
    'private.current_profile_id()',
    'complete_onboarding(account_type,text,text,boolean,boolean,boolean)',
    'get_my_profile()',
    -- M3: avatars (only the server writes files; users set their own path)
    'set_my_avatar(text)',
    -- M4: skills
    'search_skills(text,integer)',
    'set_my_skills(uuid[])'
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

-- 6. Views bypass RLS unless they run as the invoker. Prefer invoker views
--    over column-granted tables (as public_profiles does, M3). A view that
--    must run as owner needs review, an explicit column list, and an entry here.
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
  array[
    -- M3: invoker view over the public columns of active profiles
    'public_profiles'
  ],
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

-- 11. Every column privilege of the API roles is pinned (M3 security review).
-- Column grants decide what is public, so any new grant must be added here on
-- purpose. Format: role:schema.table.column:privilege.
select set_eq(
  $$
    select grantee || ':' || table_schema || '.' || table_name || '.'
      || column_name || ':' || privilege_type
    from information_schema.column_privileges
    where grantee in ('anon', 'authenticated')
      and table_schema in ('public', 'private')
  $$,
  array[
    'anon:public.business_details.profile_id:SELECT',
    'anon:public.business_details.verification_state:SELECT',
    'anon:public.profiles.account_type:SELECT',
    'anon:public.profiles.area_label:SELECT',
    'anon:public.profiles.avatar_path:SELECT',
    'anon:public.profiles.bio:SELECT',
    'anon:public.profiles.completed_engagements_count:SELECT',
    'anon:public.profiles.display_name:SELECT',
    'anon:public.profiles.id:SELECT',
    'anon:public.profiles.is_client_enabled:SELECT',
    'anon:public.profiles.is_contact_verified:SELECT',
    'anon:public.profiles.is_worker_enabled:SELECT',
    'anon:public.profiles.member_since:SELECT',
    'anon:public.profiles.status:SELECT',
    'anon:public.public_profiles.account_type:SELECT',
    'anon:public.public_profiles.area_label:SELECT',
    'anon:public.public_profiles.avatar_path:SELECT',
    'anon:public.public_profiles.bio:SELECT',
    'anon:public.public_profiles.business_verification_state:SELECT',
    'anon:public.public_profiles.completed_engagements_count:SELECT',
    'anon:public.public_profiles.display_name:SELECT',
    'anon:public.public_profiles.id:SELECT',
    'anon:public.public_profiles.is_client_enabled:SELECT',
    'anon:public.public_profiles.is_contact_verified:SELECT',
    'anon:public.public_profiles.is_worker_enabled:SELECT',
    'anon:public.public_profiles.member_since:SELECT',
    'authenticated:public.app_config.created_at:SELECT',
    'authenticated:public.app_config.description:SELECT',
    'authenticated:public.app_config.key:SELECT',
    'authenticated:public.app_config.updated_at:SELECT',
    'authenticated:public.app_config.value:SELECT',
    'authenticated:public.business_details.profile_id:SELECT',
    'authenticated:public.business_details.verification_state:SELECT',
    'authenticated:public.profile_private.age_attested_at:SELECT',
    'authenticated:public.profile_private.age_policy_version:SELECT',
    'authenticated:public.profile_private.created_at:SELECT',
    'authenticated:public.profile_private.profile_id:SELECT',
    'authenticated:public.profile_private.terms_accepted_at:SELECT',
    'authenticated:public.profile_private.terms_accepted_version:SELECT',
    'authenticated:public.profile_private.updated_at:SELECT',
    'authenticated:public.profiles.account_type:SELECT',
    'authenticated:public.profiles.area_label:SELECT',
    'authenticated:public.profiles.avatar_path:SELECT',
    'authenticated:public.profiles.bio:SELECT',
    'authenticated:public.profiles.bio:UPDATE',
    'authenticated:public.profiles.completed_engagements_count:SELECT',
    'authenticated:public.profiles.display_name:SELECT',
    'authenticated:public.profiles.display_name:UPDATE',
    'authenticated:public.profiles.id:SELECT',
    'authenticated:public.profiles.is_client_enabled:SELECT',
    'authenticated:public.profiles.is_client_enabled:UPDATE',
    'authenticated:public.profiles.is_contact_verified:SELECT',
    'authenticated:public.profiles.is_worker_enabled:SELECT',
    'authenticated:public.profiles.is_worker_enabled:UPDATE',
    'authenticated:public.profiles.member_since:SELECT',
    'authenticated:public.profiles.status:SELECT',
    'authenticated:public.profiles.timezone:UPDATE',
    'authenticated:public.public_profiles.account_type:SELECT',
    'authenticated:public.public_profiles.area_label:SELECT',
    'authenticated:public.public_profiles.avatar_path:SELECT',
    'authenticated:public.public_profiles.bio:SELECT',
    'authenticated:public.public_profiles.business_verification_state:SELECT',
    'authenticated:public.public_profiles.completed_engagements_count:SELECT',
    'authenticated:public.public_profiles.display_name:SELECT',
    'authenticated:public.public_profiles.id:SELECT',
    'authenticated:public.public_profiles.is_client_enabled:SELECT',
    'authenticated:public.public_profiles.is_contact_verified:SELECT',
    'authenticated:public.public_profiles.is_worker_enabled:SELECT',
    'authenticated:public.public_profiles.member_since:SELECT',
    'authenticated:public.staff_roles.granted_at:SELECT',
    'authenticated:public.staff_roles.granted_by:SELECT',
    'authenticated:public.staff_roles.role:SELECT',
    'authenticated:public.staff_roles.user_id:SELECT',
    -- M4: public taxonomy (usable rows only, via RLS) and workers' skills
    'anon:public.categories.id:SELECT',
    'anon:public.categories.slug:SELECT',
    'anon:public.categories.name_id:SELECT',
    'anon:public.categories.name_en:SELECT',
    'anon:public.categories.sort_order:SELECT',
    'anon:public.skills.id:SELECT',
    'anon:public.skills.category_id:SELECT',
    'anon:public.skills.slug:SELECT',
    'anon:public.skills.name_id:SELECT',
    'anon:public.skills.name_en:SELECT',
    'anon:public.skills.sort_order:SELECT',
    'anon:public.skill_aliases.id:SELECT',
    'anon:public.skill_aliases.skill_id:SELECT',
    'anon:public.skill_aliases.alias:SELECT',
    'anon:public.profile_skills.profile_id:SELECT',
    'anon:public.profile_skills.skill_id:SELECT',
    'authenticated:public.categories.id:SELECT',
    'authenticated:public.categories.slug:SELECT',
    'authenticated:public.categories.name_id:SELECT',
    'authenticated:public.categories.name_en:SELECT',
    'authenticated:public.categories.sort_order:SELECT',
    'authenticated:public.skills.id:SELECT',
    'authenticated:public.skills.category_id:SELECT',
    'authenticated:public.skills.slug:SELECT',
    'authenticated:public.skills.name_id:SELECT',
    'authenticated:public.skills.name_en:SELECT',
    'authenticated:public.skills.sort_order:SELECT',
    'authenticated:public.skill_aliases.id:SELECT',
    'authenticated:public.skill_aliases.skill_id:SELECT',
    'authenticated:public.skill_aliases.alias:SELECT',
    'authenticated:public.profile_skills.profile_id:SELECT',
    'authenticated:public.profile_skills.skill_id:SELECT'
  ],
  'anon/authenticated column privileges match the reviewed allowlist'
);

-- 12. No table-wide DELETE, TRUNCATE or TRIGGER for the API roles: deletes go
-- through RPCs (column privileges above cover SELECT/INSERT/UPDATE/REFERENCES).
select is_empty(
  $$
    select r.rolname || ':' || c.oid::regclass::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join (values ('anon'), ('authenticated')) as r (rolname)
    where n.nspname in ('public', 'private')
      and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and has_table_privilege(r.rolname, c.oid, 'delete,truncate,trigger')
  $$,
  'anon/authenticated have no DELETE, TRUNCATE or TRIGGER on any table'
);

select * from finish();
rollback;
