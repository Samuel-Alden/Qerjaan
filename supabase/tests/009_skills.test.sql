-- M4 (SK-01, SK-02): taxonomy visibility, search, and workers' skills.
begin;
select plan(41);

select tests.create_user('wina');   -- worker
select tests.create_user('cliff');  -- client only
select tests.create_user('suki');   -- worker, later suspended
select tests.create_user('mod');
insert into public.staff_roles (user_id, role) values (tests.get_user_id('mod'), 'moderator');

select tests.authenticate_as('wina');
select public.complete_onboarding('individual', 'Wina', null, true, false, true);
reset role;
select tests.authenticate_as('cliff');
select public.complete_onboarding('individual', 'Cliff', null, true, true, false);
reset role;
select tests.authenticate_as('suki');
select public.complete_onboarding('individual', 'Suki', null, true, false, true);
reset role;

-- Test-only taxonomy rows that must never be visible or selectable.
insert into public.categories (slug, name_id, name_en, policy_status)
  values ('t-restricted-cat', 'Kategori terbatas', 'Restricted category', 'restricted');
insert into public.skills (category_id, slug, name_id, name_en, policy_status, is_active)
select c.id, v.slug, v.name_id, v.name_en, v.policy_status::public.policy_status, v.is_active
from (values
  ('rumah-perbaikan', 't-listrik', 'Instalasi listrik uji', 'Electrical test', 'restricted', true),
  ('rumah-perbaikan', 't-terlarang', 'Jasa terlarang uji', 'Prohibited test', 'prohibited', true),
  ('rumah-perbaikan', 't-nonaktif', 'Skill nonaktif uji', 'Inactive test', 'allowed', false),
  ('t-restricted-cat', 't-in-restricted-cat', 'Skill kategori terbatas', 'In restricted category', 'allowed', true)
) as v (cat, slug, name_id, name_en, policy_status, is_active)
join public.categories c on c.slug = v.cat;
insert into public.skill_aliases (skill_id, alias)
select id, 'tukang listrik uji' from public.skills where slug = 't-listrik';
insert into public.skill_aliases (skill_id, alias)
select id, 'jasa gelap uji' from public.skills where slug = 't-terlarang';

select set_config('t.pipa', (select id::text from public.skills where slug = 'perbaikan-pipa-ringan'), true);
select set_config('t.foto', (select id::text from public.skills where slug = 'fotografi'), true);
select set_config('t.cat', (select id::text from public.skills where slug = 'pengecatan-dinding'), true);
select set_config('t.listrik', (select id::text from public.skills where slug = 't-listrik'), true);
select set_config('t.terlarang', (select id::text from public.skills where slug = 't-terlarang'), true);
select set_config('t.nonaktif', (select id::text from public.skills where slug = 't-nonaktif'), true);
select set_config('t.in_cat', (select id::text from public.skills where slug = 't-in-restricted-cat'), true);
select set_config('t.wina', (select id::text from public.profiles where display_name = 'Wina'), true);
select set_config('t.suki', (select id::text from public.profiles where display_name = 'Suki'), true);

-- ---------------------------------------------------------------------------
-- Seeded taxonomy
-- ---------------------------------------------------------------------------
select set_eq(
  $$ select slug from public.categories where slug not like 't-%' $$,
  array['rumah-perbaikan', 'digital-kreatif', 'suruhan-antar', 'les-bimbingan'],
  'the four approved groups are seeded (PRD-6)'
);
select is(
  (select count(*)::int from public.skills s
   join public.categories c on c.id = s.category_id
   where s.slug not like 't-%' and s.policy_status = 'allowed' and s.is_active
     and c.policy_status = 'allowed'),
  26,
  'the 26 draft skills are seeded as allowed'
);
select is(
  (select count(*)::int from public.skills s
   where s.slug not like 't-%' and not exists (select 1 from public.skill_aliases a where a.skill_id = s.id)),
  0,
  'every seeded skill has at least one synonym'
);
select is(
  (select column_default from information_schema.columns
   where table_schema = 'public' and table_name = 'skills' and column_name = 'policy_status'),
  '''restricted''::policy_status',
  'new skills default to restricted (fail closed)'
);

-- ---------------------------------------------------------------------------
-- Visibility: only usable taxonomy rows
-- ---------------------------------------------------------------------------
select tests.authenticate_as_anon();
select is((select count(*)::int from public.categories where slug like 't-%'), 0,
  'anon cannot see restricted categories');
select is((select count(*)::int from public.skills where slug like 't-%'), 0,
  'anon cannot see restricted, prohibited, inactive skills or skills in restricted categories');
select is((select count(*)::int from public.skill_aliases where alias in ('tukang listrik uji', 'jasa gelap uji')), 0,
  'synonyms of restricted and prohibited skills are hidden');
select is((select count(*)::int from public.skills), 26,
  'anon sees exactly the usable skills');
select throws_ok(
  $$ select policy_status from public.skills $$, '42501', null,
  'policy status is not readable through the API'
);
select throws_ok(
  $$ insert into public.categories (slug, name_id, name_en) values ('x', 'x', 'x') $$, '42501', null,
  'anon cannot change the taxonomy'
);
select throws_ok(
  $$ select * from public.search_skills('ledeng') $$, '42501', null,
  'anon cannot call search_skills yet (M7)'
);
reset role;

select tests.authenticate_as('cliff');
select throws_ok(
  $$ update public.skills set name_id = 'x' $$, '42501', null,
  'users cannot change the taxonomy'
);
reset role;

-- ---------------------------------------------------------------------------
-- Search (SK-02)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('cliff');
select is((select slug from public.search_skills('ledeng') limit 1), 'perbaikan-pipa-ringan',
  'a synonym maps to the canonical skill');
select is((select matched_alias from public.search_skills('ledeng') limit 1), 'ledeng',
  'search reports which synonym matched');
select is((select slug from public.search_skills('Fotgrafi') limit 1), 'fotografi',
  'search tolerates typos and case');
select is((select slug from public.search_skills('Graphic design') limit 1), 'desain-grafis',
  'English names are searchable');
select is((select count(*)::int from public.search_skills('listrik')), 0,
  'restricted skills are not searchable, even by synonym');
select is((select count(*)::int from public.search_skills('nonaktif')), 0,
  'inactive skills are not searchable');
select is((select count(*)::int from public.search_skills('kategori terbatas')), 0,
  'skills in a restricted category are not searchable');
select is((select count(*)::int from public.search_skills('jasa gelap')), 0,
  'prohibited skills are not searchable by synonym');
select is((select count(*)::int from public.search_skills('le_s')), 0,
  'underscores are matched literally');
select throws_ok(
  $$ select policy_status from public.categories $$, '42501', null,
  'signed-in users cannot read policy status either'
);
select is((select count(*)::int from public.search_skills('%')), 0,
  'LIKE wildcards are matched literally');
select is((select count(*)::int from public.search_skills('a')), 0,
  'queries shorter than 2 characters return nothing');
select ok((select count(*) from public.search_skills('an', 500)) <= 20,
  'results are capped at 20');
reset role;

-- ---------------------------------------------------------------------------
-- set_my_skills (SK-01)
-- ---------------------------------------------------------------------------
select tests.authenticate_as_anon();
select throws_ok($$ select public.set_my_skills('{}') $$, '42501', null,
  'anon cannot set skills');
reset role;

select tests.authenticate_as('cliff');
select throws_ok(
  $$ select public.set_my_skills(array[current_setting('t.foto')::uuid]) $$,
  '42501', 'WORKER_NOT_ENABLED',
  'only worker-enabled profiles can list skills'
);
reset role;

select tests.authenticate_as('wina');
select is(
  public.set_my_skills(array[current_setting('t.pipa')::uuid, current_setting('t.foto')::uuid,
                             current_setting('t.pipa')::uuid, null]),
  2,
  'a worker can set skills (duplicates and nulls ignored)'
);
select throws_ok(
  $$ select public.set_my_skills(array[current_setting('t.listrik')::uuid]) $$,
  '22023', 'SKILL_NOT_AVAILABLE', 'restricted skills cannot be selected'
);
select throws_ok(
  $$ select public.set_my_skills(array[current_setting('t.terlarang')::uuid, current_setting('t.nonaktif')::uuid, current_setting('t.in_cat')::uuid]) $$,
  '22023', 'SKILL_NOT_AVAILABLE', 'prohibited, inactive and restricted-category skills cannot be selected'
);
select throws_ok(
  $$ select public.set_my_skills((select array_agg(id) from (select id from public.skills limit 21) s)) $$,
  '22023', 'TOO_MANY_SKILLS', 'at most 20 skills'
);
select throws_ok(
  $$ select public.set_my_skills(array_fill(current_setting('t.foto')::uuid, array[101])) $$,
  '22023', 'TOO_MANY_SKILLS', 'oversized arrays are rejected before any work'
);
select is(
  public.set_my_skills(array_fill(current_setting('t.foto')::uuid, array[30])),
  1, 'the limit counts distinct skills'
);
select is(
  public.set_my_skills(array[current_setting('t.foto')::uuid, current_setting('t.cat')::uuid]),
  2, 'setting skills again replaces the list'
);
select set_eq(
  $$ select skill_id::text from public.profile_skills where profile_id = current_setting('t.wina')::uuid $$,
  array[current_setting('t.foto'), current_setting('t.cat')],
  'the old skill is removed and the new one added'
);
select throws_ok(
  $$ insert into public.profile_skills (profile_id, skill_id) values (current_setting('t.wina')::uuid, current_setting('t.pipa')::uuid) $$,
  '42501', null, 'profile skills cannot be written directly'
);
reset role;

-- ---------------------------------------------------------------------------
-- Public visibility of workers' skills
-- ---------------------------------------------------------------------------
select tests.authenticate_as('suki');
select public.set_my_skills(array[current_setting('t.foto')::uuid]);
reset role;
update public.profiles set status = 'suspended' where display_name = 'Suki';
-- Wina stops offering services; a skill she lists is later restricted.
update public.profiles set is_worker_enabled = false where display_name = 'Wina';

select tests.authenticate_as_anon();
select is(
  (select count(*)::int from public.profile_skills
   where profile_id in (current_setting('t.wina')::uuid, current_setting('t.suki')::uuid)),
  0,
  'skills of suspended or non-worker profiles are not public'
);
reset role;

update public.profiles set is_worker_enabled = true where display_name = 'Wina';
update public.skills set policy_status = 'restricted' where slug = 'pengecatan-dinding';
select tests.authenticate_as('wina');
select set_eq(
  $$ select skill_id::text from public.profile_skills where profile_id = current_setting('t.wina')::uuid $$,
  array[current_setting('t.foto')],
  'a skill that becomes restricted is hidden from its owner too'
);
reset role;
select tests.authenticate_as('suki');
select throws_ok(
  $$ select public.set_my_skills('{}') $$, '42501', 'PROFILE_NOT_ACTIVE',
  'a suspended worker cannot change skills'
);
reset role;
select tests.authenticate_as_anon();
select set_eq(
  $$ select skill_id::text from public.profile_skills where profile_id = current_setting('t.wina')::uuid $$,
  array[current_setting('t.foto')],
  'a skill that becomes restricted disappears from public profiles'
);
reset role;

select tests.authenticate_as('mod', null, 'aal2');
select is(
  (select count(*)::int from public.profile_skills where profile_id = current_setting('t.suki')::uuid),
  1,
  'moderators can see the skills of suspended profiles'
);
reset role;

select * from finish();
rollback;
