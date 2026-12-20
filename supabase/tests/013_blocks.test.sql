-- M8 (MOD-02, part): blocks. A block hides both people from each other while
-- signed in; signed-out visitors and moderators are unaffected; the blocked
-- person cannot see who blocked them.
begin;
select plan(53);

-- Isolate from other local data (e2e listings), as in 012. Rolled back.
update public.service_listings set is_hidden = true where not is_hidden;

select tests.create_user('ana');    -- blocks budi
select tests.create_user('budi');   -- blocked by ana
select tests.create_user('cici');   -- bystander
select tests.create_user('dedi');   -- limits
select tests.create_user('mod');
insert into public.staff_roles (user_id, role) values (tests.get_user_id('mod'), 'moderator');

select set_config('t.digital', (select id::text from public.categories where slug = 'digital-kreatif'), true);
select set_config('t.foto', (select id::text from public.skills where slug = 'fotografi'), true);

-- ana and budi are workers with one active remote listing and a skill each.
select tests.authenticate_as('ana');
select public.complete_onboarding('individual', 'Ana', null, true, true, true);
select public.set_my_skills(array[current_setting('t.foto')::uuid]);
select set_config('t.ana_l', public.save_listing(null, current_setting('t.digital')::uuid, 'Uji blok Ana',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 150000, null,
  array[current_setting('t.foto')::uuid])::text, true);
select public.set_listing_status(current_setting('t.ana_l')::uuid, 'active');
reset role;
select tests.authenticate_as('budi');
select public.complete_onboarding('individual', 'Budi', null, true, true, true);
select public.set_my_skills(array[current_setting('t.foto')::uuid]);
select set_config('t.budi_l', public.save_listing(null, current_setting('t.digital')::uuid, 'Uji blok Budi',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 150000, null,
  array[current_setting('t.foto')::uuid])::text, true);
select public.set_listing_status(current_setting('t.budi_l')::uuid, 'active');
reset role;
select tests.authenticate_as('cici');
select public.complete_onboarding('individual', 'Cici', null, true, true, false);
reset role;
select tests.authenticate_as('dedi');
select public.complete_onboarding('individual', 'Dedi', null, true, true, false);
reset role;
select tests.authenticate_as('mod', null, 'aal2');
select public.complete_onboarding('individual', 'Mod', null, true, true, false);
reset role;

select set_config('t.ana', (select id::text from public.profiles where owner_user_id = tests.get_user_id('ana')), true);
select set_config('t.budi', (select id::text from public.profiles where owner_user_id = tests.get_user_id('budi')), true);
select set_config('t.cici', (select id::text from public.profiles where owner_user_id = tests.get_user_id('cici')), true);
select set_config('t.dedi', (select id::text from public.profiles where owner_user_id = tests.get_user_id('dedi')), true);

-- Search helper: titles of the test listings visible to the current role.
create function pg_temp.found() returns text[] language sql as $$
  select coalesce(array_agg(title order by title), '{}')
  from public.search_public_listings(null, null, null, null, null, null, 'newest', null, 20)
  where title like 'Uji blok%';
$$;
grant execute on function pg_temp.found() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Blocking
-- ---------------------------------------------------------------------------
select tests.authenticate_as('ana');
select lives_ok($$ select public.block_profile(current_setting('t.budi')::uuid) $$, 'ana blocks budi');
select lives_ok($$ select public.block_profile(current_setting('t.budi')::uuid) $$, 'blocking again is harmless');
select is((select count(*) from public.blocks)::int, 1, 'the blocker sees their own block, once');
select is((select display_name from public.get_my_blocks()), 'Budi', 'get_my_blocks lists the blocked name');

-- Hidden for the blocker.
select is((select count(*) from public.public_profiles where id = current_setting('t.budi')::uuid)::int, 0,
  'the blocker no longer sees the blocked profile');
select is((select count(*) from public.profiles where id = current_setting('t.budi')::uuid)::int, 0,
  'not through the profiles table either');
select is((select count(*) from public.service_listings where id = current_setting('t.budi_l')::uuid)::int, 0,
  'nor their listing');
select is((select count(*) from public.service_listing_skills where listing_id = current_setting('t.budi_l')::uuid)::int, 0,
  'nor their listing''s skills');
select is((select count(*) from public.profile_skills where profile_id = current_setting('t.budi')::uuid)::int, 0,
  'nor their profile skills');
select is((select count(*) from public.worker_settings where profile_id = current_setting('t.budi')::uuid)::int, 0,
  'nor their worker settings');
select is(pg_temp.found(), array['Uji blok Ana'], 'search hides the blocked person''s listing from the blocker');
select is((select count(*) from public.public_profiles where id = current_setting('t.ana')::uuid)::int, 1,
  'the blocker still sees their own profile');
select is((select count(*) from public.service_listings where id = current_setting('t.ana_l')::uuid)::int, 1,
  'and their own listing');
reset role;

-- Hidden for the blocked person, who cannot see who blocked them.
select tests.authenticate_as('budi');
select is((select count(*) from public.blocks)::int, 0, 'the blocked person cannot see the block');
select is((select count(*) from public.get_my_blocks())::int, 0, 'nor in get_my_blocks');
select is((select count(*) from public.public_profiles where id = current_setting('t.ana')::uuid)::int, 0,
  'the blocked person no longer sees the blocker');
select is((select count(*) from public.service_listings where id = current_setting('t.ana_l')::uuid)::int, 0,
  'nor the blocker''s listing');
select is(pg_temp.found(), array['Uji blok Budi'], 'search hides the blocker''s listing from the blocked person');
reset role;

-- Not hidden for anyone else.
select tests.authenticate_as('cici');
select is((select count(*) from public.public_profiles
  where id in (current_setting('t.ana')::uuid, current_setting('t.budi')::uuid))::int, 2,
  'a bystander still sees both');
select is(pg_temp.found(), array['Uji blok Ana', 'Uji blok Budi'], 'and finds both listings');
reset role;
select tests.authenticate_as_anon();
select is((select count(*) from public.public_profiles
  where id in (current_setting('t.ana')::uuid, current_setting('t.budi')::uuid))::int, 2,
  'signed-out visitors still see both');
select is(pg_temp.found(), array['Uji blok Ana', 'Uji blok Budi'], 'and find both listings');
select throws_ok($$ select count(*) from public.blocks $$, '42501', null, 'anon cannot read blocks');
select throws_ok($$ select public.block_profile(current_setting('t.budi')::uuid) $$, '42501', null,
  'anon cannot block');
select throws_ok($$ select public.get_my_blocks() $$, '42501', null, 'anon cannot list blocks');
reset role;
select tests.authenticate_as('mod', null, 'aal2');
select is((select count(*) from public.profiles
  where id in (current_setting('t.ana')::uuid, current_setting('t.budi')::uuid))::int, 2,
  'moderators still see both');
select is((select count(*) from public.blocks where blocked_profile_id = current_setting('t.budi')::uuid)::int, 1,
  'moderators can read blocks');
reset role;

-- The shared helper sees both directions.
select ok(private.is_blocked(current_setting('t.ana')::uuid, current_setting('t.budi')::uuid), 'is_blocked(a, b)');
select ok(private.is_blocked(current_setting('t.budi')::uuid, current_setting('t.ana')::uuid), 'is_blocked(b, a)');
select ok(not private.is_blocked(current_setting('t.ana')::uuid, current_setting('t.cici')::uuid),
  'is_blocked is false for an unrelated pair');

-- ---------------------------------------------------------------------------
-- Both directions, and unblocking
-- ---------------------------------------------------------------------------
-- budi can block ana too, with the same answer as any block (nothing reveals
-- that ana already blocked budi).
select tests.authenticate_as('budi');
select lives_ok($$ select public.block_profile(current_setting('t.ana')::uuid) $$,
  'the blocked person can block back, with the usual answer');
select is((select display_name from public.get_my_blocks()), 'Ana', 'and sees only their own block');
reset role;

select tests.authenticate_as('ana');
select lives_ok($$ select public.unblock_profile(current_setting('t.budi')::uuid) $$, 'ana unblocks budi');
select is((select count(*) from public.get_my_blocks())::int, 0, 'ana''s list is empty');
select is((select count(*) from public.public_profiles where id = current_setting('t.budi')::uuid)::int, 0,
  'budi stays hidden from ana while budi''s own block exists');
select lives_ok($$ select public.unblock_profile(current_setting('t.budi')::uuid) $$, 'unblocking again is harmless');
reset role;
select tests.authenticate_as('budi');
select lives_ok($$ select public.unblock_profile(current_setting('t.ana')::uuid) $$, 'budi unblocks ana');
select is((select count(*) from public.public_profiles where id = current_setting('t.ana')::uuid)::int, 1,
  'with no block left, budi sees ana again');
reset role;
select tests.authenticate_as('ana');
select is(pg_temp.found(), array['Uji blok Ana', 'Uji blok Budi'], 'and ana finds budi''s listing again');
reset role;

-- ---------------------------------------------------------------------------
-- Rules and limits
-- ---------------------------------------------------------------------------
select tests.authenticate_as('cici');
select throws_ok($$ select public.block_profile(current_setting('t.cici')::uuid) $$, '22023', 'CANNOT_BLOCK_SELF',
  'nobody can block themselves');
select throws_ok($$ select public.block_profile(gen_random_uuid()) $$, 'P0002', 'PROFILE_NOT_FOUND',
  'unknown profiles cannot be blocked');
select throws_ok($$ select public.block_profile(null) $$, '22023', 'INVALID_ARGUMENT', 'a profile is required');
select throws_ok($$ insert into public.blocks (blocker_profile_id, blocked_profile_id)
  values (current_setting('t.cici')::uuid, current_setting('t.ana')::uuid) $$, '42501', null,
  'blocks cannot be inserted directly');
select throws_ok($$ delete from public.blocks $$, '42501', null, 'blocks cannot be deleted directly');
reset role;

-- At most block_max_per_profile blocks (lowered here; rolled back).
update public.app_config set value = '1' where key = 'block_max_per_profile';
select tests.authenticate_as('cici');
select lives_ok($$ select public.block_profile(current_setting('t.ana')::uuid) $$, 'a first block within the cap');
select throws_ok($$ select public.block_profile(current_setting('t.budi')::uuid) $$, '22023', 'BLOCK_LIMIT_REACHED',
  'the cap is enforced');
reset role;
update public.app_config set value = '500' where key = 'block_max_per_profile';

-- At most block_writes_per_hour block/unblock actions (lowered here).
update public.app_config set value = '2' where key = 'block_writes_per_hour';
select tests.authenticate_as('dedi');
select public.block_profile(current_setting('t.ana')::uuid);
select public.unblock_profile(current_setting('t.ana')::uuid);
select throws_ok($$ select public.block_profile(current_setting('t.budi')::uuid) $$, 'QJ429', 'RATE_LIMITED',
  'block and unblock actions are rate limited');
reset role;
update public.app_config set value = '30' where key = 'block_writes_per_hour';

-- Suspended users cannot block.
update public.profiles set status = 'suspended' where id = current_setting('t.dedi')::uuid;
select tests.authenticate_as('dedi');
select throws_ok($$ select public.block_profile(current_setting('t.budi')::uuid) $$, '42501', 'PROFILE_NOT_ACTIVE',
  'suspended users cannot block');
reset role;

-- ---------------------------------------------------------------------------
-- Search filters, and profiles that stop being active (M8 security review)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('ana');
select public.block_profile(current_setting('t.budi')::uuid);
select is(
  (select coalesce(array_agg(title order by title), '{}') from public.search_public_listings(
     current_setting('t.digital')::uuid, current_setting('t.foto')::uuid, 'remote', 'fixed',
     null, null, 'price', null, 20) where title like 'Uji blok%'),
  array['Uji blok Ana'], 'filtered and price-sorted searches also hide blocked listings');
reset role;

update public.profiles set status = 'suspended' where id = current_setting('t.budi')::uuid;
select tests.authenticate_as('ana');
select is((select display_name from public.get_my_blocks()), null,
  'a blocked profile that is no longer active loses its name in the list');
select is((select avatar_path from public.get_my_blocks()), null, 'and its avatar');
select lives_ok($$ select public.unblock_profile(current_setting('t.budi')::uuid) $$,
  'but can still be unblocked');
reset role;
select tests.authenticate_as('cici');
select throws_ok($$ select public.block_profile(current_setting('t.budi')::uuid) $$, 'P0002', 'PROFILE_NOT_FOUND',
  'non-active profiles cannot be blocked, with the same answer as an unknown id');
reset role;

select * from finish();
rollback;
