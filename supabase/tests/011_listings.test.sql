-- M6 (SK-03/04/05): service listings.
begin;
select plan(66);

select tests.create_user('wina');   -- worker with a service area
select tests.create_user('remo');   -- remote-only worker, no area
select tests.create_user('cli');    -- client only
select tests.create_user('olah');   -- second worker with an area
select tests.create_user('mod');
insert into public.staff_roles (user_id, role) values (tests.get_user_id('mod'), 'moderator');

select tests.authenticate_as('wina');
select public.complete_onboarding('individual', 'Wina', null, true, false, true);
select public.set_my_service_area((select id from public.service_areas where slug = 'balikpapan-selatan-sepinggan'), 10000);
select public.set_my_worker_settings(true, true, true);
reset role;
select tests.authenticate_as('remo');
select public.complete_onboarding('individual', 'Remo', null, true, false, true);
reset role;
select tests.authenticate_as('cli');
select public.complete_onboarding('individual', 'Cli', null, true, true, false);
reset role;
select tests.authenticate_as('olah');
select public.complete_onboarding('individual', 'Olah', null, true, false, true);
select public.set_my_service_area((select id from public.service_areas where slug = 'balikpapan-selatan-sepinggan'), 5000);
select public.set_my_worker_settings(true, true, true);
reset role;
select tests.authenticate_as('mod', null, 'aal2');
select public.complete_onboarding('individual', 'Mod', null, true, true, false);
reset role;

-- Test-only taxonomy rows that must not be usable.
insert into public.categories (slug, name_id, name_en, policy_status)
  values ('t-restricted-cat', 'Kategori terbatas', 'Restricted', 'restricted');
insert into public.skills (category_id, slug, name_id, name_en, policy_status)
select id, 't-restricted-skill', 'Skill terbatas', 'Restricted skill', 'restricted'
from public.categories where slug = 'digital-kreatif';
insert into public.skills (category_id, slug, name_id, name_en, policy_status)
select id, 't-skill-in-restricted-cat', 'Skill uji', 'Test skill', 'allowed'
from public.categories where slug = 't-restricted-cat';

select set_config('t.digital', (select id::text from public.categories where slug = 'digital-kreatif'), true);
select set_config('t.rumah', (select id::text from public.categories where slug = 'rumah-perbaikan'), true);
select set_config('t.restricted_cat', (select id::text from public.categories where slug = 't-restricted-cat'), true);
select set_config('t.foto', (select id::text from public.skills where slug = 'fotografi'), true);
select set_config('t.desain', (select id::text from public.skills where slug = 'desain-grafis'), true);
select set_config('t.pipa', (select id::text from public.skills where slug = 'perbaikan-pipa-ringan'), true);
select set_config('t.cat_skill', (select id::text from public.skills where slug = 'pengecatan-dinding'), true);
select set_config('t.restricted_skill', (select id::text from public.skills where slug = 't-restricted-skill'), true);
select set_config('t.skill_in_rcat', (select id::text from public.skills where slug = 't-skill-in-restricted-cat'), true);
select set_config('t.six_digital', (
  select array_agg(id)::text from (select s.id from public.skills s join public.categories c on c.id = s.category_id
   where c.slug = 'digital-kreatif' and s.policy_status = 'allowed' order by s.sort_order limit 6) x), true);

-- ---------------------------------------------------------------------------
-- Creating and validating content
-- ---------------------------------------------------------------------------
select tests.authenticate_as('wina');
select set_config('t.l1', public.save_listing(
  null, current_setting('t.digital')::uuid, 'Foto produk UMKM',
  'Foto produk untuk toko online, termasuk edit dasar.', 'remote', 'fixed', 150000,
  '1-2 hari', array[current_setting('t.foto')::uuid, current_setting('t.desain')::uuid])::text, true);
select is((select status::text from public.service_listings where id = current_setting('t.l1')::uuid),
  'draft', 'a new listing starts as a draft');
select is((select count(*)::int from public.service_listing_skills where listing_id = current_setting('t.l1')::uuid),
  2, 'its skills are stored');

select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Abc',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 150000, null, array[current_setting('t.foto')::uuid]) $$,
  '22023', 'INVALID_TITLE', 'titles need 5–100 characters');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Judul yang valid',
  'Terlalu pendek', 'remote', 'fixed', 150000, null, array[current_setting('t.foto')::uuid]) $$,
  '22023', 'INVALID_DESCRIPTION', 'descriptions need 20–4000 characters');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Judul yang valid',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'quote', 150000, null, array[current_setting('t.foto')::uuid]) $$,
  '22023', 'INVALID_PRICE', '"quote required" has no price');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Judul yang valid',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', null, null, array[current_setting('t.foto')::uuid]) $$,
  '22023', 'INVALID_PRICE', 'other price types need a price');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Judul yang valid',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'hourly', 999, null, array[current_setting('t.foto')::uuid]) $$,
  '22023', 'INVALID_PRICE', 'prices start at Rp1.000');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Judul yang valid',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'starting', 100000001, null, array[current_setting('t.foto')::uuid]) $$,
  '22023', 'INVALID_PRICE', 'prices end at Rp100.000.000');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Judul yang valid',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 50000, null, array[current_setting('t.pipa')::uuid]) $$,
  '22023', 'INVALID_SKILLS', 'skills must belong to the listing''s category');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Judul yang valid',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 50000, null, current_setting('t.six_digital')::uuid[]) $$,
  '22023', 'INVALID_SKILLS', 'at most 5 skills');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Judul yang valid',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 50000, null, '{}') $$,
  '22023', 'INVALID_SKILLS', 'at least 1 skill');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Judul yang valid',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 50000, null, array[current_setting('t.restricted_skill')::uuid]) $$,
  '22023', 'INVALID_SKILLS', 'restricted skills cannot be used');
select throws_ok($$ select public.save_listing(null, current_setting('t.restricted_cat')::uuid, 'Judul yang valid',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 50000, null, array[current_setting('t.skill_in_rcat')::uuid]) $$,
  '22023', 'CATEGORY_NOT_AVAILABLE', 'restricted categories cannot be used (T14)');
select set_config('t.quote', public.save_listing(null, current_setting('t.digital')::uuid, 'Desain logo sesuai brief',
  'Logo dan identitas visual sederhana untuk usaha kecil.', 'remote', 'quote', null, null,
  array[current_setting('t.desain')::uuid])::text, true);
select is((select price_idr from public.service_listings where id = current_setting('t.quote')::uuid),
  null, '"quote required" listings are stored without a price');
select throws_ok($$ insert into public.service_listings (owner_profile_id, category_id, title, description, delivery_mode, price_type)
  values (gen_random_uuid(), current_setting('t.digital')::uuid, 'x', 'x', 'remote', 'quote') $$,
  '42501', null, 'listings cannot be inserted directly');
select throws_ok($$ update public.service_listings set price_idr = 1 $$,
  '42501', null, 'listings cannot be updated directly');
reset role;

select tests.authenticate_as('cli');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Judul yang valid',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 50000, null, array[current_setting('t.foto')::uuid]) $$,
  '42501', 'WORKER_NOT_ENABLED', 'only workers can create listings');
reset role;
select tests.authenticate_as_anon();
select throws_ok($$ select public.set_listing_status(current_setting('t.l1')::uuid, 'active') $$,
  '42501', null, 'anon cannot change listings');
select is((select count(*)::int from public.service_listings where id = current_setting('t.l1')::uuid),
  0, 'drafts are not public');
reset role;

-- ---------------------------------------------------------------------------
-- Publishing and status changes
-- ---------------------------------------------------------------------------
select tests.authenticate_as('olah');
select throws_ok($$ select public.save_listing(current_setting('t.l1')::uuid, current_setting('t.digital')::uuid, 'Diambil alih',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 50000, null, array[current_setting('t.foto')::uuid]) $$,
  'P0002', 'LISTING_NOT_FOUND', 'another user cannot edit a listing');
select throws_ok($$ select public.set_listing_status(current_setting('t.l1')::uuid, 'archived') $$,
  'P0002', 'LISTING_NOT_FOUND', 'another user cannot change its status');
reset role;

select tests.authenticate_as('wina');
select lives_ok($$ select public.set_listing_status(current_setting('t.l1')::uuid, 'active') $$,
  'the owner can publish a draft');
reset role;
select tests.authenticate_as_anon();
select is((select title from public.service_listings where id = current_setting('t.l1')::uuid),
  'Foto produk UMKM', 'active listings are public');
select is((select count(*)::int from public.service_listing_skills where listing_id = current_setting('t.l1')::uuid),
  2, 'with their skills');
reset role;

select tests.authenticate_as('wina');
select lives_ok($$ select public.set_listing_status(current_setting('t.l1')::uuid, 'paused') $$, 'active → paused');
select throws_ok($$ select public.set_listing_status(current_setting('t.l1')::uuid, 'draft') $$,
  'QJ409', 'INVALID_TRANSITION', 'a listing never goes back to draft');
select throws_ok($$ select public.set_listing_status(current_setting('t.l1')::uuid, 'paused') $$,
  'QJ409', 'INVALID_TRANSITION', 'pausing twice is not a transition');
reset role;
select tests.authenticate_as_anon();
select is((select count(*)::int from public.service_listings where id = current_setting('t.l1')::uuid),
  0, 'paused listings are not public');
reset role;
select tests.authenticate_as('wina');
select lives_ok($$ select public.set_listing_status(current_setting('t.l1')::uuid, 'active') $$, 'paused → active');
select lives_ok($$ select public.set_listing_status(current_setting('t.quote')::uuid, 'archived') $$, 'draft → archived');
select throws_ok($$ select public.set_listing_status(current_setting('t.quote')::uuid, 'active') $$,
  'QJ409', 'INVALID_TRANSITION', 'archived is final');
select throws_ok($$ select public.save_listing(current_setting('t.quote')::uuid, current_setting('t.digital')::uuid, 'Desain logo sesuai brief',
  'Logo dan identitas visual sederhana untuk usaha kecil.', 'remote', 'quote', null, null, array[current_setting('t.desain')::uuid]) $$,
  'QJ409', 'LISTING_ARCHIVED', 'archived listings cannot be edited');
select set_config('t.dup', public.duplicate_listing(current_setting('t.quote')::uuid)::text, true);
select is(
  (select status::text || ':' || title || ':' || (select count(*) from public.service_listing_skills where listing_id = l.id)
   from public.service_listings l where l.id = current_setting('t.dup')::uuid),
  'draft:Desain logo sesuai brief:1',
  'duplicating an archived listing creates a draft with the same content and skills'
);
reset role;

-- ---------------------------------------------------------------------------
-- In-person listings need a service area (product owner decision)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('remo');
select set_config('t.remo_phys', public.save_listing(null, current_setting('t.rumah')::uuid, 'Perbaikan keran bocor',
  'Ganti keran dan perbaiki saluran mampet di rumah.', 'physical', 'fixed', 100000, null,
  array[current_setting('t.pipa')::uuid])::text, true);
select throws_ok($$ select public.set_listing_status(current_setting('t.remo_phys')::uuid, 'active') $$,
  '22023', 'PHYSICAL_REQUIRES_AREA', 'an in-person listing cannot be published without a service area');
select set_config('t.remo_remote', public.save_listing(null, current_setting('t.digital')::uuid, 'Edit foto online',
  'Edit dan retouch foto yang dikirim secara online.', 'remote', 'hourly', 50000, null,
  array[current_setting('t.foto')::uuid])::text, true);
select public.set_listing_status(current_setting('t.remo_remote')::uuid, 'active');
select throws_ok($$ select public.save_listing(current_setting('t.remo_remote')::uuid, current_setting('t.digital')::uuid, 'Edit foto online',
  'Edit dan retouch foto yang dikirim secara online.', 'either', 'hourly', 50000, null, array[current_setting('t.foto')::uuid]) $$,
  '22023', 'PHYSICAL_REQUIRES_AREA', 'an active listing cannot be switched to in-person without an area');
select is((select delivery_mode::text from public.service_listings where id = current_setting('t.remo_remote')::uuid),
  'remote', 'the rejected edit changed nothing');
reset role;

select tests.authenticate_as('wina');
select set_config('t.phys', public.save_listing(null, current_setting('t.rumah')::uuid, 'Cat dinding kamar',
  'Pengecatan dinding kamar, cat disediakan oleh klien.', 'physical', 'starting', 300000, '1 hari',
  array[current_setting('t.cat_skill')::uuid])::text, true);
select set_config('t.either', public.save_listing(null, current_setting('t.digital')::uuid, 'Foto acara keluarga',
  'Foto acara di lokasi, atau edit foto yang dikirim online.', 'either', 'hourly', 200000, null,
  array[current_setting('t.foto')::uuid])::text, true);
select lives_ok($$ select public.set_listing_status(current_setting('t.phys')::uuid, 'active') $$,
  'with a service area and in-person work on, an in-person listing can be published');
select public.set_listing_status(current_setting('t.either')::uuid, 'active');
select public.delete_my_location();
reset role;
select is(
  (select status::text || ':' || coalesce(pause_reason, '-') from public.service_listings where id = current_setting('t.phys')::uuid),
  'paused:physical_unavailable',
  'deleting the service area pauses in-person-only listings automatically'
);
select is((select status::text from public.service_listings where id = current_setting('t.either')::uuid),
  'active', '"either" listings stay active (remote work is still possible)');
select tests.authenticate_as('wina');
select throws_ok($$ select public.set_listing_status(current_setting('t.phys')::uuid, 'active') $$,
  '22023', 'PHYSICAL_REQUIRES_AREA', 'it cannot be reactivated until there is an area again');
reset role;

select tests.authenticate_as('olah');
select set_config('t.olah_phys', public.save_listing(null, current_setting('t.rumah')::uuid, 'Perbaikan pipa rumah',
  'Perbaikan pipa ringan di rumah, alat dibawa sendiri.', 'physical', 'fixed', 120000, null,
  array[current_setting('t.pipa')::uuid])::text, true);
select public.set_listing_status(current_setting('t.olah_phys')::uuid, 'active');
select public.set_my_worker_settings(true, false, true);
select is((select status::text from public.service_listings where id = current_setting('t.olah_phys')::uuid),
  'paused', 'turning off in-person work pauses in-person-only listings');
select lives_ok($$ select public.set_listing_status(current_setting('t.olah_phys')::uuid, 'archived') $$,
  'an automatically paused listing can still be archived');
select is((select pause_reason from public.service_listings where id = current_setting('t.olah_phys')::uuid),
  null, 'the system pause reason is cleared on manual changes');
reset role;

-- ---------------------------------------------------------------------------
-- Limit of non-archived listings (app_config)
-- ---------------------------------------------------------------------------
update public.app_config set value = '3' where key = 'listing_max_per_worker';
select tests.authenticate_as('remo');
-- Remo has 2 listings; a third reaches the limit of 3, a fourth is refused.
select public.save_listing(null, current_setting('t.digital')::uuid, 'Listing ketiga',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 50000, null, array[current_setting('t.foto')::uuid]);
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Listing keempat',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 50000, null, array[current_setting('t.foto')::uuid]) $$,
  '22023', 'LISTING_LIMIT_REACHED', 'creating beyond the limit is refused');
select throws_ok($$ select public.duplicate_listing(current_setting('t.remo_remote')::uuid) $$,
  '22023', 'LISTING_LIMIT_REACHED', 'duplicating beyond the limit is refused');
select public.set_listing_status(current_setting('t.remo_phys')::uuid, 'archived');
select lives_ok($$ select public.duplicate_listing(current_setting('t.remo_remote')::uuid) $$,
  'archived listings do not count towards the limit');
reset role;
update public.app_config set value = '20' where key = 'listing_max_per_worker';

-- ---------------------------------------------------------------------------
-- Public visibility follows the owner, moderation and the taxonomy
-- ---------------------------------------------------------------------------
select tests.authenticate_as('mod', null, 'aal2');
select is((select count(*)::int from public.service_listings where id in
  (current_setting('t.dup')::uuid, current_setting('t.phys')::uuid)), 2,
  'moderators can see drafts and paused listings');
reset role;
select tests.authenticate_as('olah');
select is((select count(*)::int from public.service_listings where id = current_setting('t.dup')::uuid), 0,
  'other users cannot see someone''s drafts');
reset role;

update public.service_listings set is_hidden = true where id = current_setting('t.l1')::uuid;
select tests.authenticate_as_anon();
select is((select count(*)::int from public.service_listings where id = current_setting('t.l1')::uuid), 0,
  'hidden listings are not public (MOD-04)');
reset role;
select tests.authenticate_as('wina');
select is((select count(*)::int from public.service_listings where id = current_setting('t.l1')::uuid), 1,
  'the owner still sees a hidden listing');
reset role;
update public.service_listings set is_hidden = false where id = current_setting('t.l1')::uuid;

update public.profiles set is_worker_enabled = false where display_name = 'Remo';
update public.profiles set status = 'suspended' where display_name = 'Olah';
update public.categories set policy_status = 'restricted' where slug = 'digital-kreatif';
select tests.authenticate_as_anon();
select is((select count(*)::int from public.service_listings where id = current_setting('t.remo_remote')::uuid), 0,
  'listings of profiles that stopped offering services are not public');
select is((select count(*)::int from public.service_listings where owner_profile_id =
  (select id from public.profiles where display_name = 'Olah')), 0,
  'listings of suspended profiles are not public');
select is((select count(*)::int from public.service_listings where id = current_setting('t.either')::uuid), 0,
  'listings in a category that becomes restricted are not public');
reset role;

-- ---------------------------------------------------------------------------
-- Security review follow-ups (M6)
-- ---------------------------------------------------------------------------
update public.categories set policy_status = 'allowed' where slug = 'digital-kreatif';

-- Text hygiene: no control, zero-width or text-direction characters.
select tests.authenticate_as('wina');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, E'Judul\u202Eterbalik',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 50000, null, array[current_setting('t.foto')::uuid]) $$,
  '22023', 'INVALID_TITLE', 'titles reject text-direction override characters');
select throws_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, E'Judul\u200Btersembunyi',
  'Deskripsi yang cukup panjang untuk lolos.', 'remote', 'fixed', 50000, null, array[current_setting('t.foto')::uuid]) $$,
  '22023', 'INVALID_TITLE', 'titles reject zero-width characters');
select lives_ok($$ select public.save_listing(null, current_setting('t.digital')::uuid, 'Judul dengan baris',
  E'Baris pertama deskripsi.\nBaris kedua deskripsi.', 'remote', 'fixed', 50000, null, array[current_setting('t.foto')::uuid]) $$,
  'descriptions may contain line breaks');

-- Moderator-hidden listings cannot be duplicated back into circulation.
reset role;
update public.service_listings set is_hidden = true where id = current_setting('t.l1')::uuid;
select tests.authenticate_as('wina');
select throws_ok($$ select public.duplicate_listing(current_setting('t.l1')::uuid) $$,
  'QJ409', 'LISTING_HIDDEN', 'a hidden listing cannot be duplicated');
reset role;
update public.service_listings set is_hidden = false where id = current_setting('t.l1')::uuid;

-- Moderation columns are for signed-in owners and moderators only.
select tests.authenticate_as_anon();
select throws_ok($$ select is_hidden from public.service_listings $$, '42501', null,
  'anon cannot read moderation columns');
select is(
  (select count(*)::int from public.service_listing_skills ls
   where ls.listing_id = current_setting('t.dup')::uuid), 0,
  'skills of drafts are not public');
reset role;

-- Skills are written only through the RPCs.
select tests.authenticate_as('wina');
select throws_ok($$ insert into public.service_listing_skills (listing_id, skill_id)
  values (current_setting('t.l1')::uuid, current_setting('t.desain')::uuid) $$,
  '42501', null, 'listing skills cannot be inserted directly');
select throws_ok($$ delete from public.service_listing_skills $$,
  '42501', null, 'listing skills cannot be deleted directly');
reset role;
select tests.authenticate_as('mod', null, 'aal2');
select is((select count(*)::int from public.service_listing_skills ls
  where ls.listing_id = current_setting('t.dup')::uuid), 1,
  'moderators can read the skills of drafts');
reset role;

-- An active "either" listing stays editable without an area if the mode is unchanged.
select tests.authenticate_as('wina');
select lives_ok($$ select public.save_listing(current_setting('t.either')::uuid, current_setting('t.digital')::uuid,
  'Foto acara keluarga (diperbarui)', 'Foto acara di lokasi, atau edit foto yang dikirim online.', 'either', 'hourly',
  200000, null, array[current_setting('t.foto')::uuid]) $$,
  'an active "either" listing can be corrected after the area was removed');
reset role;

-- Publishing needs a confirmed email (ID-02).
update public.profiles set contact_verified_at = null where display_name = 'Wina';
select tests.authenticate_as('wina');
select throws_ok($$ select public.set_listing_status(current_setting('t.dup')::uuid, 'active') $$,
  'QJ403', 'EMAIL_NOT_CONFIRMED', 'publishing requires a confirmed email');
reset role;

-- Limits fail closed when a setting is missing.
delete from public.app_config where key = 'listing_max_per_worker';
select tests.authenticate_as('wina');
select throws_ok($$ select public.duplicate_listing(current_setting('t.l1')::uuid) $$,
  'P0001', 'CONFIG_MISSING: listing_max_per_worker', 'a missing limit refuses the write instead of allowing it');
reset role;

-- Write rate limit (anti-spam).
update public.app_config set value = '1' where key = 'listing_writes_per_hour';
select tests.authenticate_as('remo');
select throws_ok($$ select public.set_listing_status(current_setting('t.remo_remote')::uuid, 'paused') $$,
  'QJ429', 'RATE_LIMITED', 'listing writes are rate limited per worker');
reset role;

select * from finish();
rollback;
