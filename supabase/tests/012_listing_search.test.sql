-- M7: public listing search (PRD §5.7). Test areas sit at exact distances east
-- of a "client" area, so the both-radii rule and band edges can be checked.
begin;
select plan(36);

-- Isolate the tests from whatever else the local database holds (e.g. e2e
-- listings): hide every existing listing. Rolled back with the transaction.
update public.service_listings set is_hidden = true where not is_hidden;

-- Test neighbourhoods: the searcher's area and worker areas at known distances.
insert into public.service_areas (slug, city, district, name, centre)
select v.slug, 'Kota Uji', 'Kecamatan Uji', v.name,
       extensions.st_project(extensions.st_setsrid(extensions.st_makepoint(116.9, -1.25), 4326)::extensions.geography,
                             v.metres, radians(90))
from (values ('t-client', 'Titik klien', 0),
             ('t-4990', 'Uji 4,99 km', 4990),
             ('t-5000', 'Uji 5,00 km', 5000),
             ('t-5010', 'Uji 5,01 km', 5010),
             ('t-7000', 'Uji 7 km', 7000),
             ('t-30000', 'Uji 30 km', 30000)) as v (slug, name, metres);
select set_config('t.client_area', (select id::text from public.service_areas where slug = 't-client'), true);
select set_config('t.digital', (select id::text from public.categories where slug = 'digital-kreatif'), true);
select set_config('t.rumah', (select id::text from public.categories where slug = 'rumah-perbaikan'), true);
select set_config('t.foto', (select id::text from public.skills where slug = 'fotografi'), true);
select set_config('t.desain', (select id::text from public.skills where slug = 'desain-grafis'), true);
select set_config('t.pipa', (select id::text from public.skills where slug = 'perbaikan-pipa-ringan'), true);

-- Creates a worker, optionally with an area, and publishes one listing.
create function pg_temp.worker_with_listing(
  p_user text, p_area text, p_radius integer, p_mode public.listing_delivery_mode,
  p_title text, p_price_type public.listing_price_type, p_price bigint, p_skill text
) returns uuid language plpgsql as $$
declare v_listing uuid; v_category uuid;
begin
  perform tests.create_user(p_user);
  perform tests.authenticate_as(p_user);
  perform public.complete_onboarding('individual', p_title || ' Worker', null, true, false, true);
  if p_area is not null then
    perform public.set_my_service_area((select id from public.service_areas where slug = p_area), p_radius);
    perform public.set_my_worker_settings(true, true, true);
  end if;
  select category_id into v_category from public.skills where slug = p_skill;
  v_listing := public.save_listing(null, v_category, p_title,
    'Deskripsi layanan uji yang cukup panjang.', p_mode, p_price_type, p_price, null,
    array[(select id from public.skills where slug = p_skill)]);
  perform public.set_listing_status(v_listing, 'active');
  reset role;
  return v_listing;
end $$;

select set_config('t.near', pg_temp.worker_with_listing('w4990', 't-4990', 5000, 'physical', 'Uji dekat 4,99', 'fixed', 100000, 'perbaikan-pipa-ringan')::text, true);
select set_config('t.edge', pg_temp.worker_with_listing('w5000', 't-5000', 5000, 'physical', 'Uji tepat 5,00', 'fixed', 90000, 'perbaikan-pipa-ringan')::text, true);
select set_config('t.over', pg_temp.worker_with_listing('w5010', 't-5010', 50000, 'physical', 'Uji lewat 5,01', 'starting', 80000, 'perbaikan-pipa-ringan')::text, true);
select set_config('t.small', pg_temp.worker_with_listing('w7000', 't-7000', 5000, 'physical', 'Uji radius kecil', 'hourly', 70000, 'perbaikan-pipa-ringan')::text, true);
select set_config('t.far', pg_temp.worker_with_listing('w30k', 't-30000', 50000, 'physical', 'Uji jauh 30', 'fixed', 60000, 'perbaikan-pipa-ringan')::text, true);
select set_config('t.remote', pg_temp.worker_with_listing('wremote', null, null, 'remote', 'Uji remote foto', 'quote', null, 'fotografi')::text, true);
select set_config('t.either', pg_temp.worker_with_listing('weither', 't-4990', 10000, 'either', 'Uji either tanpa area', 'fixed', 50000, 'desain-grafis')::text, true);
-- The "either" worker removes their area: the listing stays active, as remote only.
select tests.authenticate_as('weither');
select public.delete_my_location();
reset role;

-- Listings that must never appear.
select set_config('t.paused', pg_temp.worker_with_listing('wpaused', 't-4990', 5000, 'physical', 'Uji dijeda', 'fixed', 100000, 'perbaikan-pipa-ringan')::text, true);
select tests.authenticate_as('wpaused');
select public.set_listing_status(current_setting('t.paused')::uuid, 'paused');
reset role;
select set_config('t.hidden', pg_temp.worker_with_listing('whidden', 't-4990', 5000, 'physical', 'Uji tersembunyi', 'fixed', 100000, 'perbaikan-pipa-ringan')::text, true);
update public.service_listings set is_hidden = true where id = current_setting('t.hidden')::uuid;
select set_config('t.suspended', pg_temp.worker_with_listing('wsusp', 't-4990', 5000, 'physical', 'Uji ditangguhkan', 'fixed', 100000, 'perbaikan-pipa-ringan')::text, true);
update public.profiles set status = 'suspended' where display_name = 'Uji ditangguhkan Worker';
select set_config('t.notworker', pg_temp.worker_with_listing('wnot', 't-4990', 5000, 'physical', 'Uji bukan pekerja', 'fixed', 100000, 'perbaikan-pipa-ringan')::text, true);
update public.profiles set is_worker_enabled = false where display_name = 'Uji bukan pekerja Worker';

-- Results limited to this test's listings (titles start with "Uji").
create function pg_temp.ids(p_area uuid, p_max integer, p_mode text default null)
returns setof uuid language sql as $$
  select id from public.search_public_listings(null, null, p_mode, null, p_area, p_max, 'newest', null, 20)
  where title like 'Uji%'
$$;
grant execute on function pg_temp.ids(uuid, integer, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Visibility
-- ---------------------------------------------------------------------------
select tests.authenticate_as_anon();
select ok(
  (select count(*) from public.search_public_listings(null, null, null, null, null, null, 'newest', null, 20)) > 0,
  'anyone can search listings'
);
select is(
  (select count(*)::int from public.search_public_listings(null, null, null, null, null, null, 'newest', null, 20)
   where id in (current_setting('t.paused')::uuid, current_setting('t.hidden')::uuid,
                current_setting('t.suspended')::uuid, current_setting('t.notworker')::uuid)),
  0,
  'paused, hidden, suspended and non-worker listings never appear'
);
reset role;

-- ---------------------------------------------------------------------------
-- No area chosen: everything visible, no distances
-- ---------------------------------------------------------------------------
select tests.authenticate_as_anon();
select is((select count(*)::int from pg_temp.ids(null, null)), 7, 'without an area all 7 visible test listings appear');
select is(
  (select count(*)::int from public.search_public_listings(null, null, null, null, null, null, 'newest', null, 20)
   where title like 'Uji%' and distance_band is not null),
  0, 'without an area there are no distance bands');
reset role;

-- ---------------------------------------------------------------------------
-- Both-radii rule (OQ-1) and band edges
-- ---------------------------------------------------------------------------
select tests.authenticate_as_anon();
select ok(current_setting('t.near')::uuid in (select pg_temp.ids(current_setting('t.client_area')::uuid, 5000)),
  '4.99 km is within a 5 km search');
select ok(current_setting('t.edge')::uuid in (select pg_temp.ids(current_setting('t.client_area')::uuid, 5000)),
  'exactly 5.00 km is within a 5 km search (inclusive)');
select ok(current_setting('t.over')::uuid not in (select pg_temp.ids(current_setting('t.client_area')::uuid, 5000)),
  '5.01 km is outside a 5 km search');
select ok(current_setting('t.over')::uuid in (select pg_temp.ids(current_setting('t.client_area')::uuid, 10000)),
  '5.01 km is within a 10 km search');
select ok(current_setting('t.small')::uuid not in (select pg_temp.ids(current_setting('t.client_area')::uuid, 10000)),
  'a worker whose own radius (5 km) does not reach 7 km is hidden, even in a 10 km search');
select ok(current_setting('t.far')::uuid not in (select pg_temp.ids(current_setting('t.client_area')::uuid, 25000)),
  '30 km is outside a 25 km search');
select ok(current_setting('t.far')::uuid in (select pg_temp.ids(current_setting('t.client_area')::uuid, 50000)),
  '30 km is within a 50 km search when the worker travels 50 km');
select is(
  (select string_agg(distance_band, ',' order by distance_band) from public.search_public_listings(
     null, null, null, null, current_setting('t.client_area')::uuid, 50000, 'newest', null, 20)
   where id in (current_setting('t.near')::uuid, current_setting('t.edge')::uuid, current_setting('t.over')::uuid, current_setting('t.far')::uuid)),
  '25_50,5_10,lte5,lte5',
  'bands: 4.99 and 5.00 km → ≤5, 5.01 km → 5–10, 30 km → 25–50'
);
select ok(current_setting('t.remote')::uuid in (select pg_temp.ids(current_setting('t.client_area')::uuid, 5000)),
  'remote listings appear whatever the area');
select is(
  (select distance_band from public.search_public_listings(null, null, null, null,
     current_setting('t.client_area')::uuid, 5000, 'newest', null, 20) where id = current_setting('t.remote')::uuid),
  null, 'remote listings have no distance band');
select ok(current_setting('t.either')::uuid in (select pg_temp.ids(current_setting('t.client_area')::uuid, 5000)),
  '"either" without a worker area appears as remote');
select ok(current_setting('t.either')::uuid not in (select pg_temp.ids(current_setting('t.client_area')::uuid, 5000, 'in_person')),
  '... but not in an in-person search (M6 follow-up)');
select ok(current_setting('t.remote')::uuid not in (select pg_temp.ids(current_setting('t.client_area')::uuid, 5000, 'in_person')),
  'remote listings are excluded from in-person searches');
select ok(current_setting('t.near')::uuid not in (select pg_temp.ids(null, null, 'remote')),
  'in-person listings are excluded from remote searches');
reset role;

-- ---------------------------------------------------------------------------
-- Filters, sorting and paging
-- ---------------------------------------------------------------------------
select tests.authenticate_as_anon();
select is(
  (select count(*)::int from public.search_public_listings(current_setting('t.digital')::uuid, null, null, null, null, null, 'newest', null, 20)
   where title like 'Uji%'),
  2, 'category filter');
select is(
  (select title from public.search_public_listings(null, current_setting('t.desain')::uuid, null, null, null, null, 'newest', null, 20)
   where title like 'Uji%'),
  'Uji either tanpa area', 'skill filter');
select is(
  (select count(*)::int from public.search_public_listings(null, null, null, 'quote', null, null, 'newest', null, 20)
   where title like 'Uji%'),
  1, 'price type filter');
select is(
  (select array_agg(title order by sort_k1, sort_k2, id) from public.search_public_listings(
     current_setting('t.rumah')::uuid, null, null, null, null, null, 'price', null, 20) where title like 'Uji%'),
  array['Uji jauh 30', 'Uji radius kecil', 'Uji lewat 5,01', 'Uji tepat 5,00', 'Uji dekat 4,99'],
  'price sort: lowest first');
-- Independent of other data in the database: the first sort key puts every
-- quote-only listing after every priced one.
select is(
  (select sort_k1 from public.search_public_listings(null, current_setting('t.foto')::uuid, 'remote', 'quote',
     null, null, 'price', null, 20) where id = current_setting('t.remote')::uuid),
  1::numeric, 'quote-only listings sort last (first sort key 1, priced listings 0)');
select is(
  (select array_agg(distance_band order by sort_k1, sort_k2, id) from public.search_public_listings(
     current_setting('t.rumah')::uuid, null, null, null, current_setting('t.client_area')::uuid, 50000, 'nearest', null, 20)
   where title like 'Uji%'),
  array['lte5', 'lte5', '5_10', '25_50'], 'nearest sort orders by band');
select is(
  (select count(*)::int from public.search_public_listings(null, null, null, null, null, null, 'newest', null, 500)),
  least(20, (select count(*)::int from public.search_public_listings(null, null, null, null, null, null, 'newest', null, 20))),
  'at most 20 results per page');
reset role;

-- Paging: three pages of 2 cover the rumah listings with no duplicates or gaps.
create temp table pages (page int, id uuid, k1 numeric, k2 numeric);
grant all on pages to anon;
select tests.authenticate_as_anon();
insert into pages select 1, id, sort_k1, sort_k2 from public.search_public_listings(
  current_setting('t.rumah')::uuid, null, null, null, null, null, 'newest', null, 2) where title like 'Uji%';
insert into pages select 2, s.id, s.sort_k1, s.sort_k2 from public.search_public_listings(
  current_setting('t.rumah')::uuid, null, null, null, null, null, 'newest',
  (select k1 || '|' || k2 || '|' || id from pages where page = 1 order by k1 desc, k2 desc, id desc limit 1), 2) s
  where s.title like 'Uji%';
insert into pages select 3, s.id, s.sort_k1, s.sort_k2 from public.search_public_listings(
  current_setting('t.rumah')::uuid, null, null, null, null, null, 'newest',
  (select k1 || '|' || k2 || '|' || id from pages where page = 2 order by k1 desc, k2 desc, id desc limit 1), 2) s
  where s.title like 'Uji%';
select is((select count(distinct id)::int from pages), 5, 'cursor paging returns every listing once');
select is((select count(*)::int from pages), 5, '... with no duplicates');
select throws_ok($$ select * from public.search_public_listings(null, null, null, null, null, null, 'newest', 'not-a-cursor', 20) $$,
  '22023', 'INVALID_CURSOR', 'malformed cursors are rejected');
select throws_ok($$ select * from public.search_public_listings(null, null, null, null, null, 7000, 'newest', null, 20) $$,
  '22023', 'INVALID_ARGUMENT', 'only the offered distances are accepted');
select throws_ok($$ select * from public.search_public_listings(null, null, 'teleport', null, null, null, 'newest', null, 20) $$,
  '22023', 'INVALID_ARGUMENT', 'unknown work modes are rejected');
reset role;

-- ---------------------------------------------------------------------------
-- Security review follow-ups (M7)
-- ---------------------------------------------------------------------------
-- Parity: the definer function never returns a listing that RLS hides from anon.
create temp table rls_visible (id uuid);
grant all on rls_visible to anon;
select tests.authenticate_as_anon();
insert into rls_visible select id from public.service_listings;
select is(
  (select count(*)::int from public.search_public_listings(null, null, null, null, null, null, 'newest', null, 20) s
   where s.id not in (select id from rls_visible)),
  0, 'search results are a subset of what RLS shows anonymous visitors');
reset role;

-- An "either" listing whose worker has an area in range shows a band.
select set_config('t.either_area', pg_temp.worker_with_listing('weither2', 't-4990', 10000, 'either', 'Uji either dengan area', 'fixed', 55000, 'desain-grafis')::text, true);
select tests.authenticate_as_anon();
select is(
  (select distance_band from public.search_public_listings(null, null, null, null,
     current_setting('t.client_area')::uuid, 5000, 'newest', null, 20) where id = current_setting('t.either_area')::uuid),
  'lte5', '"either" listings in range show a distance band');
select is(
  (select sort_k1 from public.search_public_listings(null, null, null, null, null, null, 'nearest', null, 20)
   where id = current_setting('t.either_area')::uuid),
  0::numeric, '"nearest" without an area falls back to newest');
select throws_ok($$ select * from public.find_nearest_service_area('NaN', 116.9) $$,
  '22023', 'INVALID_COORDINATES', 'anon lookups reject invalid coordinates');
reset role;

-- Restricted categories and skills disappear from search.
update public.skills set policy_status = 'restricted' where slug = 'desain-grafis';
select tests.authenticate_as_anon();
select is(
  (select count(*)::int from public.search_public_listings(null, current_setting('t.desain')::uuid, null, null, null, null, 'newest', null, 20)),
  0, 'a restricted skill matches nothing');
reset role;
update public.categories set policy_status = 'restricted' where slug = 'rumah-perbaikan';
select tests.authenticate_as_anon();
select is(
  (select count(*)::int from pg_temp.ids(null, null) as r (id) where r.id in (current_setting('t.near')::uuid, current_setting('t.far')::uuid)),
  0, 'listings in a restricted category disappear from search');
reset role;

select * from finish();
rollback;
