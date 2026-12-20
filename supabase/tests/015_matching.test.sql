-- M10: worker unavailability and the eligible-worker search (PRD §7.1).
-- Test areas sit at exact distances east of the client's area.
begin;
select plan(51);

insert into public.service_areas (slug, city, district, name, centre)
select v.slug, 'Kota Uji', 'Kecamatan Uji', v.name,
       extensions.st_project(extensions.st_setsrid(extensions.st_makepoint(116.9, -1.25), 4326)::extensions.geography,
                             v.metres, radians(90))
from (values ('m-client', 'Titik klien', 0),
             ('m-4990', 'Uji 4,99 km', 4990),
             ('m-5000', 'Uji 5,00 km', 5000),
             ('m-5010', 'Uji 5,01 km', 5010),
             ('m-7000', 'Uji 7 km', 7000)) as v (slug, name, metres);

select set_config('t.rumah', (select id::text from public.categories where slug = 'rumah-perbaikan'), true);
select set_config('t.digital', (select id::text from public.categories where slug = 'digital-kreatif'), true);
select set_config('t.pipa', (select id::text from public.skills where slug = 'perbaikan-pipa-ringan'), true);
select set_config('t.cat', (select id::text from public.skills where slug = 'pengecatan-dinding'), true);
select set_config('t.foto', (select id::text from public.skills where slug = 'fotografi'), true);
select set_config('t.gigday', ((now() + interval '2 days') at time zone 'Asia/Makassar')::date::text, true);

-- A worker with skills, optionally an area (with in-person work on) and a listing.
create function pg_temp.worker(
  p_user text, p_area text, p_radius integer, p_skills text[],
  p_price_type public.listing_price_type default null, p_price bigint default null
) returns uuid language plpgsql as $$
declare v_id uuid; v_listing uuid; v_cat uuid;
begin
  perform tests.create_user(p_user);
  perform tests.authenticate_as(p_user);
  perform public.complete_onboarding('individual', 'M ' || p_user, null, true, false, true);
  perform public.set_my_skills(array(select id from public.skills where slug = any (p_skills)));
  if p_area is not null then
    perform public.set_my_service_area((select id from public.service_areas where slug = p_area), p_radius);
    perform public.set_my_worker_settings(true, true, true);
  end if;
  if p_price_type is not null then
    select category_id into v_cat from public.skills where slug = p_skills[1];
    v_listing := public.save_listing(null, v_cat, 'Layanan ' || p_user,
      'Deskripsi layanan uji yang cukup panjang.',
      case when p_area is null then 'remote' else 'physical' end::public.listing_delivery_mode,
      p_price_type, p_price, null, array(select id from public.skills where slug = any (p_skills)));
    perform public.set_listing_status(v_listing, 'active');
  end if;
  select id into v_id from public.profiles where display_name = 'M ' || p_user;
  reset role;
  return v_id;
end $$;

-- The client (also a worker with the same skill, to test self-exclusion).
select tests.create_user('mcli');
select tests.authenticate_as('mcli');
select public.complete_onboarding('individual', 'M mcli', null, true, true, true);
select public.set_my_skills(array[current_setting('t.pipa')::uuid]);
select public.set_my_service_area((select id from public.service_areas where slug = 'm-client'), 50000);
select public.set_my_worker_settings(true, true, true);
reset role;
select set_config('t.cli', (select id::text from public.profiles where display_name = 'M mcli'), true);

select set_config('t.w4990', pg_temp.worker('m4990', 'm-4990', 5000, array['perbaikan-pipa-ringan', 'pengecatan-dinding'], 'fixed', 100000)::text, true);
select set_config('t.w5000', pg_temp.worker('m5000', 'm-5000', 5000, array['perbaikan-pipa-ringan'])::text, true);
select set_config('t.w5010', pg_temp.worker('m5010', 'm-5010', 50000, array['perbaikan-pipa-ringan'])::text, true);
select set_config('t.w7000', pg_temp.worker('m7000', 'm-7000', 5000, array['perbaikan-pipa-ringan'])::text, true);
select set_config('t.wexp', pg_temp.worker('mexp', 'm-4990', 5000, array['perbaikan-pipa-ringan'], 'fixed', 200000)::text, true);
select set_config('t.wquote', pg_temp.worker('mquote', 'm-4990', 5000, array['perbaikan-pipa-ringan'], 'quote', null)::text, true);
select set_config('t.wnoskill', pg_temp.worker('mnoskill', 'm-4990', 5000, array['fotografi'])::text, true);
select set_config('t.wremonly', pg_temp.worker('mremonly', 'm-4990', 5000, array['perbaikan-pipa-ringan'])::text, true);
select set_config('t.woff', pg_temp.worker('moff', 'm-4990', 5000, array['perbaikan-pipa-ringan'])::text, true);
select set_config('t.wblock', pg_temp.worker('mblock', 'm-4990', 5000, array['perbaikan-pipa-ringan'])::text, true);
select set_config('t.wsusp', pg_temp.worker('msusp', 'm-4990', 5000, array['perbaikan-pipa-ringan'])::text, true);
select set_config('t.wunconf', pg_temp.worker('munconf', 'm-4990', 5000, array['perbaikan-pipa-ringan'])::text, true);
select set_config('t.wdates', pg_temp.worker('mdates', 'm-4990', 5000, array['perbaikan-pipa-ringan'])::text, true);
select set_config('t.wremote', pg_temp.worker('mremote', null, null, array['fotografi'], 'quote', null)::text, true);

select tests.authenticate_as('mremonly');
select public.set_my_worker_settings(true, false, true);
reset role;
select tests.authenticate_as('moff');
select public.set_my_worker_settings(false, true, true);
reset role;
select tests.authenticate_as('mblock');
select public.block_profile(current_setting('t.cli')::uuid);
reset role;
update public.profiles set status = 'suspended' where id = current_setting('t.wsusp')::uuid;
update public.profiles set contact_verified_at = null where id = current_setting('t.wunconf')::uuid;

-- ---------------------------------------------------------------------------
-- Unavailable ranges
-- ---------------------------------------------------------------------------
select tests.authenticate_as('mdates');
select set_config('t.r1', public.add_my_unavailability(current_setting('t.gigday')::date, current_setting('t.gigday')::date)::text, true);
select is((select count(*)::int from public.worker_unavailability), 1, 'workers read their own unavailable ranges');
select throws_ok($$ select public.add_my_unavailability(current_date + 5, current_date + 4) $$,
  '22023', 'INVALID_DATES', 'the end cannot be before the start');
select throws_ok($$ select public.add_my_unavailability(current_date - 10, current_date - 5) $$,
  '22023', 'DATES_IN_PAST', 'ranges cannot be entirely in the past');
select throws_ok($$ select public.add_my_unavailability(current_date, current_date + 400) $$,
  '22023', 'DATES_TOO_FAR', 'ranges end at most a year ahead');
select set_config('t.r2', public.add_my_unavailability(current_date - 3, current_date + 30)::text, true);
select is((select starts_on from public.worker_unavailability where id = current_setting('t.r2')::uuid),
  (now() at time zone 'Asia/Makassar')::date, 'past days are trimmed to today');
select lives_ok($$ select public.remove_my_unavailability(current_setting('t.r2')::uuid) $$, 'workers remove their ranges');
reset role;

select tests.authenticate_as('m4990');
select is((select count(*)::int from public.worker_unavailability), 0, 'nobody else can read a worker''s ranges');
select throws_ok($$ select public.remove_my_unavailability(current_setting('t.r1')::uuid) $$,
  'P0002', 'UNAVAILABILITY_NOT_FOUND', 'someone else''s range is not found');
reset role;
select tests.authenticate_as_anon();
select throws_ok($$ select count(*) from public.worker_unavailability $$, '42501', null, 'anon cannot read ranges');
select throws_ok($$ select public.add_my_unavailability(current_date, current_date) $$, '42501', null,
  'anon cannot add ranges');
reset role;

update public.app_config set value = '1' where key = 'unavailability_max_per_worker';
select tests.authenticate_as('mdates');
select throws_ok($$ select public.add_my_unavailability(current_date + 50, current_date + 51) $$,
  '22023', 'UNAVAILABILITY_LIMIT_REACHED', 'the number of ranges is capped');
reset role;
update public.app_config set value = '20' where key = 'unavailability_max_per_worker';

-- A client who does not offer services cannot add ranges.
select tests.create_user('mlain');
select tests.authenticate_as('mlain');
select public.complete_onboarding('individual', 'M mlain', null, true, true, false);
select throws_ok($$ select public.add_my_unavailability(current_date, current_date) $$,
  '42501', 'WORKER_NOT_ENABLED', 'non-workers cannot add ranges');
reset role;

-- ---------------------------------------------------------------------------
-- Gigs
-- ---------------------------------------------------------------------------
create function pg_temp.physical_gig(p_radius integer, p_strict boolean)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  v_id := public.save_gig(null, current_setting('t.rumah')::uuid, 'Perbaiki keran bocor',
    'Keran di dapur bocor dan perlu diperbaiki segera.', null, 'physical',
    'range', 50000, 150000, p_strict, 'at', now() + interval '2 days', null, null,
    (select id from public.service_areas where slug = 'm-client'), p_radius, null,
    array[current_setting('t.pipa')::uuid, current_setting('t.cat')::uuid]);
  perform public.set_gig_status(v_id, 'open');
  return v_id;
end $$;

select tests.authenticate_as('mcli');
select set_config('t.g5', pg_temp.physical_gig(5000, false)::text, true);
select set_config('t.g10', pg_temp.physical_gig(10000, false)::text, true);
select set_config('t.gstrict', pg_temp.physical_gig(5000, true)::text, true);
select set_config('t.gremote', public.save_gig(null, current_setting('t.digital')::uuid, 'Foto produk toko',
  'Butuh foto produk untuk katalog online toko kami.', null, 'remote',
  'negotiable', null, null, false, 'flexible', null, null, null, null, null, null,
  array[current_setting('t.foto')::uuid])::text, true);
select public.set_gig_status(current_setting('t.gremote')::uuid, 'open');
select set_config('t.gdraft', public.save_gig(null, current_setting('t.digital')::uuid, 'Draf foto produk',
  'Butuh foto produk untuk katalog online toko kami.', null, 'remote',
  'negotiable', null, null, false, 'flexible', null, null, null, null, null, null,
  array[current_setting('t.foto')::uuid])::text, true);

create temp table r5 as select * from public.search_eligible_workers(current_setting('t.g5')::uuid);
create temp table r10 as select * from public.search_eligible_workers(current_setting('t.g10')::uuid);
create temp table rstrict as select * from public.search_eligible_workers(current_setting('t.gstrict')::uuid);
create temp table rremote as select * from public.search_eligible_workers(current_setting('t.gremote')::uuid);
-- A three-day window that the "mdates" range only partly overlaps.
select set_config('t.gwin', public.save_gig(null, current_setting('t.rumah')::uuid, 'Cat ulang pagar rumah',
  'Pagar depan perlu dicat ulang dalam beberapa hari.', null, 'physical',
  'fixed', 100000, 100000, false, 'window', now() + interval '2 days', now() + interval '5 days', null,
  (select id from public.service_areas where slug = 'm-client'), 5000, null,
  array[current_setting('t.pipa')::uuid])::text, true);
select public.set_gig_status(current_setting('t.gwin')::uuid, 'open');
create temp table rwin as select * from public.search_eligible_workers(current_setting('t.gwin')::uuid);
reset role;

-- Distance (OQ-1, MAT-04)
select ok(exists (select 1 from r5 where worker_profile_id = current_setting('t.w4990')::uuid), '4.99 km is within a 5 km search');
select ok(exists (select 1 from r5 where worker_profile_id = current_setting('t.w5000')::uuid), 'exactly 5.00 km is within a 5 km search');
select ok(not exists (select 1 from r5 where worker_profile_id = current_setting('t.w5010')::uuid), '5.01 km is outside a 5 km search');
select ok(exists (select 1 from r10 where worker_profile_id = current_setting('t.w5010')::uuid), '5.01 km is within a 10 km search');
select ok(not exists (select 1 from r10 where worker_profile_id = current_setting('t.w7000')::uuid),
  'a worker whose own radius is smaller than the distance is excluded');
select is((select distance_band from r5 where worker_profile_id = current_setting('t.w4990')::uuid), 'lte5', 'results carry a distance band');
select is((select distance_band from r10 where worker_profile_id = current_setting('t.w5010')::uuid), '5_10', 'bands follow the distance');

-- Hard filters (PRD §7.1)
select ok(not exists (select 1 from r5 where worker_profile_id = current_setting('t.cli')::uuid), 'the client never matches their own gig');
select ok(not exists (select 1 from r5 where worker_profile_id = current_setting('t.wnoskill')::uuid), 'workers without a required skill are excluded');
select ok(not exists (select 1 from r5 where worker_profile_id = current_setting('t.wremonly')::uuid), 'workers who do not work in person are excluded from in-person gigs');
select ok(not exists (select 1 from r5 where worker_profile_id = current_setting('t.woff')::uuid), 'workers not taking work are excluded');
select ok(not exists (select 1 from r5 where worker_profile_id = current_setting('t.wblock')::uuid), 'blocked pairs are excluded');
select ok(not exists (select 1 from r5 where worker_profile_id = current_setting('t.wsusp')::uuid), 'suspended workers are excluded');
select ok(not exists (select 1 from r5 where worker_profile_id = current_setting('t.wunconf')::uuid), 'workers without a confirmed email are excluded');
select ok(not exists (select 1 from r5 where worker_profile_id = current_setting('t.wdates')::uuid), 'workers unavailable on the gig''s date are excluded');

select is((select availability from rwin where worker_profile_id = current_setting('t.wdates')::uuid), 'free',
  'a partial overlap keeps the worker and is not distinguishable from free');

-- Features
select is((select skills_matched || '/' || skills_required from r5 where worker_profile_id = current_setting('t.w4990')::uuid),
  '2/2', 'skill coverage counts matched of required skills');
select is((select skills_matched || '/' || skills_required from r5 where worker_profile_id = current_setting('t.w5000')::uuid),
  '1/2', 'one of two skills is enough to be eligible (OQ-15)');
select is((select availability from r5 where worker_profile_id = current_setting('t.w4990')::uuid), 'free', 'a dated gig with no clash is "free"');
select is((select price_idr from r5 where worker_profile_id = current_setting('t.w4990')::uuid), 100000::bigint, 'the matching listing price is returned');
select ok((select listing_id is not null from r5 where worker_profile_id = current_setting('t.w4990')::uuid), 'with its listing');
select ok((select price_idr is null and listing_id is null from r5 where worker_profile_id = current_setting('t.w5000')::uuid),
  'workers without a listing still match, with no price');

-- A skill in a disabled category counts neither as required nor as matched.
update public.categories set policy_status = 'restricted' where slug = 'rumah-perbaikan';
select tests.authenticate_as('mcli');
create temp table rdisabled as select * from public.search_eligible_workers(current_setting('t.g5')::uuid);
reset role;
select is((select count(*)::int from rdisabled), 0, 'gigs in a disabled category find nobody');
update public.categories set policy_status = 'allowed' where slug = 'rumah-perbaikan';

-- Strict budget (OQ-16)
select ok(exists (select 1 from r5 where worker_profile_id = current_setting('t.wexp')::uuid), 'above-budget prices only rank lower without strict budget');
select ok(not exists (select 1 from rstrict where worker_profile_id = current_setting('t.wexp')::uuid), 'strict budget excludes a comparable price above the maximum');
select ok(exists (select 1 from rstrict where worker_profile_id = current_setting('t.wquote')::uuid), 'strict budget keeps quote-only workers');
select ok(exists (select 1 from rstrict where worker_profile_id = current_setting('t.w5000')::uuid),
  'strict budget keeps workers without any listing');

-- Remote gigs (MAT-05)
select ok(exists (select 1 from rremote where worker_profile_id = current_setting('t.wremote')::uuid), 'remote gigs ignore distance and areas');
select is((select distance_band || '|' || availability from rremote where worker_profile_id = current_setting('t.wremote')::uuid),
  null, 'remote results have no band');
select is((select availability from rremote where worker_profile_id = current_setting('t.wremote')::uuid), 'unknown', 'flexible gigs have unknown availability');
select ok(not exists (select 1 from rremote where worker_profile_id = current_setting('t.w4990')::uuid), 'remote gigs still need a required skill');

-- Privacy: no metres or coordinates in the result.
select ok(pg_get_function_result('public.search_eligible_workers(uuid)'::regprocedure) !~* 'metre|geography|geometry|point|lat|lng|lon',
  'the search returns no distance figures or coordinates');

-- Access
select tests.authenticate_as('mlain');
select throws_ok($$ select * from public.search_eligible_workers(current_setting('t.g5')::uuid) $$,
  'P0002', 'GIG_NOT_FOUND', 'only the gig owner can search');
reset role;
select tests.authenticate_as_anon();
select throws_ok($$ select * from public.search_eligible_workers(current_setting('t.g5')::uuid) $$,
  '42501', null, 'anon cannot search');
reset role;
select tests.authenticate_as('mcli');
select throws_ok($$ select * from public.search_eligible_workers(current_setting('t.gdraft')::uuid) $$,
  'QJ409', 'GIG_NOT_OPEN', 'drafts cannot be searched');
select public.set_gig_status(current_setting('t.g10')::uuid, 'cancelled', 'changed_plans');
select throws_ok($$ select * from public.search_eligible_workers(current_setting('t.g10')::uuid) $$,
  'QJ409', 'GIG_NOT_OPEN', 'closed gigs cannot be searched');
reset role;

-- Cap and rate limit
update public.app_config set value = '1' where key = 'match_max_candidates';
select tests.authenticate_as('mcli');
select is((select count(*)::int from public.search_eligible_workers(current_setting('t.g5')::uuid)), 1, 'results are capped');
reset role;
update public.app_config set value = '1' where key = 'match_searches_per_hour';
select tests.authenticate_as('mcli');
select throws_ok($$ select * from public.search_eligible_workers(current_setting('t.g5')::uuid) $$,
  'QJ429', 'RATE_LIMITED', 'searches are rate limited');
reset role;

-- Turning "offer services" off clears the ranges.
select tests.authenticate_as('mdates');
update public.profiles set is_worker_enabled = false where id = current_setting('t.wdates')::uuid;
reset role;
select is((select count(*)::int from public.worker_unavailability where profile_id = current_setting('t.wdates')::uuid), 0,
  'ranges are deleted when someone stops offering services');

select * from finish();
rollback;
