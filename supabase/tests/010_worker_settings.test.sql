-- M5 (SK-07, MAT-06/07/08/09): service areas, worker settings, private location.
begin;
select plan(49);

select tests.create_user('wira');   -- worker
select tests.create_user('kila');   -- client only
select tests.create_user('fisa');   -- physical-only worker
select tests.create_user('other');

select tests.authenticate_as('wira');
select public.complete_onboarding('individual', 'Wira', null, true, false, true);
reset role;
select tests.authenticate_as('kila');
select public.complete_onboarding('individual', 'Kila', null, true, true, false);
reset role;
select tests.authenticate_as('fisa');
select public.complete_onboarding('individual', 'Fisa', null, true, false, true);
reset role;
select tests.authenticate_as('other');
select public.complete_onboarding('individual', 'Other', null, true, true, true);
reset role;

select set_config('t.sepinggan', (select id::text from public.service_areas where slug = 'balikpapan-selatan-sepinggan'), true);
select set_config('t.joang', (select id::text from public.service_areas where slug = 'balikpapan-utara-karang-joang'), true);
select set_config('t.wira', (select id::text from public.profiles where display_name = 'Wira'), true);
select set_config('t.fisa', (select id::text from public.profiles where display_name = 'Fisa'), true);

-- ---------------------------------------------------------------------------
-- Service areas
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.service_areas), 34, 'Balikpapan has 34 kelurahan');
select is((select count(distinct district)::int from public.service_areas), 6, 'in 6 kecamatan');
select is(
  (select count(*)::int from public.service_areas
   where extensions.st_y(centre::extensions.geometry) not between -1.35 and -1.05
      or extensions.st_x(centre::extensions.geometry) not between 116.75 and 117.10),
  0,
  'every area centre lies inside Balikpapan'
);

select tests.authenticate_as_anon();
select is((select count(*)::int from public.service_areas), 34, 'anyone can read area names');
select throws_ok($$ select centre from public.service_areas $$, '42501', null,
  'area coordinates are not readable through the API');
select throws_ok($$ select * from public.find_nearest_service_area(-1.24, 116.92) $$, '42501', null,
  'anon cannot use the nearest-area lookup');
select throws_ok($$ select public.set_my_worker_settings(true, false, true) $$, '42501', null,
  'anon cannot change worker settings');
select throws_ok($$ select public.set_my_service_area(gen_random_uuid(), 5000) $$, '42501', null,
  'anon cannot set a service area');
select throws_ok($$ select public.delete_my_location() $$, '42501', null,
  'anon cannot delete locations');
reset role;

-- ---------------------------------------------------------------------------
-- Nearest-area lookup (GPS button)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('wira');
select is((select name from public.find_nearest_service_area(-1.2435, 116.9195)), 'Sepinggan',
  'a position in Sepinggan maps to Sepinggan');
select is((select count(*)::int from public.find_nearest_service_area(-6.2, 106.8)), 0,
  'a position outside Balikpapan maps to nothing');
select throws_ok($$ select * from public.find_nearest_service_area(100, 116.9) $$,
  '22023', 'INVALID_COORDINATES', 'invalid coordinates are rejected');
select throws_ok($$ select * from public.find_nearest_service_area('NaN', 116.9) $$,
  '22023', 'INVALID_COORDINATES', 'NaN coordinates are rejected');
reset role;
select tests.authenticate_as('kila');
select throws_ok($$ select * from public.find_nearest_service_area(-1.24, 116.92) $$,
  '42501', 'WORKER_NOT_ENABLED', 'only workers can use the nearest-area lookup');
select throws_ok($$ select public.set_my_service_area(current_setting('t.sepinggan')::uuid, 5000) $$,
  '42501', 'WORKER_NOT_ENABLED', 'only workers can set a service area');
reset role;

-- ---------------------------------------------------------------------------
-- Worker settings
-- ---------------------------------------------------------------------------
select tests.authenticate_as('kila');
select throws_ok($$ select public.set_my_worker_settings(true, false, true) $$,
  '42501', 'WORKER_NOT_ENABLED', 'only worker profiles have worker settings');
reset role;

select tests.authenticate_as('wira');
select throws_ok($$ select public.set_my_worker_settings(true, false, false) $$,
  '22023', 'NO_WORK_MODE', 'a worker taking work must accept at least one kind of work');
select throws_ok($$ select public.set_my_worker_settings(true, true, false) $$,
  '22023', 'LOCATION_REQUIRED', 'in-person work requires a service area');
select lives_ok($$ select public.set_my_worker_settings(true, false, true) $$,
  'remote-only work needs no location (MAT-07)');
select lives_ok($$ select public.set_my_worker_settings(false, false, false) $$,
  'a worker who is not taking work may accept nothing');
select throws_ok($$ insert into public.worker_settings (profile_id) values (current_setting('t.wira')::uuid) $$,
  '42501', null, 'settings cannot be written directly');

-- ---------------------------------------------------------------------------
-- Service area and radius (MAT-06)
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.set_my_service_area(current_setting('t.sepinggan')::uuid, 7000) $$,
  '22023', 'INVALID_RADIUS', 'only 5, 10, 25 or 50 km radii are allowed');
select throws_ok($$ select public.set_my_service_area(gen_random_uuid(), 10000) $$,
  '22023', 'AREA_NOT_AVAILABLE', 'the area must exist and be active');
select lives_ok($$ select public.set_my_service_area(current_setting('t.sepinggan')::uuid, 10000) $$,
  'a worker can choose a service area and radius');
select lives_ok($$ select public.set_my_worker_settings(true, true, true) $$,
  'with a location, in-person work can be enabled');
select is(
  (select travel_radius_m from public.worker_locations), 10000,
  'the owner can read their own area and radius'
);
select throws_ok($$ select service_point from public.worker_locations $$, '42501', null,
  'not even the owner can read the stored point');
select throws_ok($$ update public.worker_locations set travel_radius_m = 50000 $$, '42501', null,
  'locations cannot be written directly');
reset role;

select ok(
  (select extensions.st_equals(l.service_point::extensions.geometry, a.centre::extensions.geometry)
   from public.worker_locations l join public.service_areas a on a.id = l.service_area_id
   where l.profile_id = current_setting('t.wira')::uuid),
  'the stored point is the area centre, never a user position'
);
select is(
  (select area_label from public.profiles where id = current_setting('t.wira')::uuid),
  'Balikpapan Selatan',
  'the public area label is the district only'
);

-- ---------------------------------------------------------------------------
-- Visibility (MAT-09)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('other');
select is((select count(*)::int from public.worker_locations), 0,
  'another user cannot see a worker''s location');
reset role;

select tests.authenticate_as_anon();
select throws_ok($$ select * from public.worker_locations $$, '42501', null,
  'anon cannot read worker locations at all');
select is(
  (select area_label from public.public_profiles where id = current_setting('t.wira')::uuid),
  'Balikpapan Selatan',
  'the public profile shows the district'
);
select is(
  (select count(*)::int from public.public_profiles where area_label like '%Sepinggan%'),
  0,
  'the chosen kelurahan never appears publicly'
);
select is(
  (select is_available::text || accepts_physical::text || accepts_remote::text
   from public.worker_settings where profile_id = current_setting('t.wira')::uuid),
  'truetruetrue',
  'availability and work types are public'
);
select is(
  (select count(*)::int from public.worker_settings where profile_id in
    (select id from public.profiles where display_name = 'Kila')),
  0,
  'client-only profiles have no public worker settings'
);
reset role;

select tests.authenticate_as('wira');
update public.profiles set is_worker_enabled = false where display_name = 'Wira';
select is((select count(*)::int from public.worker_locations), 0,
  'turning off "offer services" deletes the private location');
reset role;
select is(
  (select coalesce(area_label, 'none') || ':' || ws.accepts_physical::text
   from public.profiles p join public.worker_settings ws on ws.profile_id = p.id
   where p.id = current_setting('t.wira')::uuid),
  'none:false',
  'and clears the public district and in-person work'
);
select tests.authenticate_as_anon();
select is(
  (select count(*)::int from public.worker_settings where profile_id = current_setting('t.wira')::uuid),
  0,
  'settings are hidden when the profile stops offering services'
);
reset role;
update public.profiles set is_worker_enabled = true where display_name = 'Wira';
select tests.authenticate_as('wira');
select public.set_my_service_area(current_setting('t.sepinggan')::uuid, 10000);
select public.set_my_worker_settings(true, true, true);
reset role;

-- A deactivated area keeps existing workers but cannot be chosen anew.
update public.service_areas set is_active = false where slug = 'balikpapan-utara-karang-joang';
select tests.authenticate_as('other');
select throws_ok($$ select public.set_my_service_area(current_setting('t.joang')::uuid, 5000) $$,
  '22023', 'AREA_NOT_AVAILABLE', 'a deactivated area cannot be chosen');
reset role;
update public.service_areas set is_active = true where slug = 'balikpapan-utara-karang-joang';

-- ---------------------------------------------------------------------------
-- Deleting a location (PRD §8)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('wira');
select lives_ok($$ select public.delete_my_location() $$, 'a worker can delete their location');
select is((select count(*)::int from public.worker_locations), 0, 'the location row is gone');
reset role;
select is(
  (select accepts_physical::text || is_available::text from public.worker_settings
   where profile_id = current_setting('t.wira')::uuid),
  'falsetrue',
  'deleting the location switches off in-person work (remote stays on)'
);
select is(
  (select area_label from public.profiles where id = current_setting('t.wira')::uuid),
  null,
  'deleting the location clears the public area'
);

select tests.authenticate_as('fisa');
select public.set_my_service_area(current_setting('t.joang')::uuid, 25000);
select public.set_my_worker_settings(true, true, false);
select public.delete_my_location();
reset role;
select is(
  (select accepts_physical::text || is_available::text from public.worker_settings
   where profile_id = current_setting('t.fisa')::uuid),
  'falsefalse',
  'a physical-only worker who deletes their location stops taking work'
);

-- ---------------------------------------------------------------------------
-- Suspension
-- ---------------------------------------------------------------------------
select tests.authenticate_as('wira');
select public.set_my_service_area(current_setting('t.sepinggan')::uuid, 5000);
reset role;
update public.profiles set status = 'suspended' where display_name = 'Wira';
select tests.authenticate_as('wira');
select throws_ok($$ select public.set_my_service_area(current_setting('t.joang')::uuid, 5000) $$,
  '42501', 'PROFILE_NOT_ACTIVE', 'a suspended worker cannot change their area');
select throws_ok($$ select public.set_my_worker_settings(true, false, true) $$,
  '42501', 'PROFILE_NOT_ACTIVE', 'a suspended worker cannot change settings');
select lives_ok($$ select public.delete_my_location() $$,
  'a suspended worker can still delete their location (personal data)');
reset role;
select tests.authenticate_as_anon();
select is(
  (select count(*)::int from public.worker_settings where profile_id = current_setting('t.wira')::uuid),
  0,
  'settings of suspended profiles are not public'
);
reset role;

select * from finish();
rollback;
