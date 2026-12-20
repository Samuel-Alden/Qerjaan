-- M9 (GIG-01, GIG-02): gig requests. Owner-only in M9; locations private.
begin;
select plan(64);

select tests.create_user('cli');    -- client
select tests.create_user('lain');   -- another client
select tests.create_user('wrk');    -- worker only
select tests.create_user('pos');    -- client for limits
select tests.create_user('mod');
insert into public.staff_roles (user_id, role) values (tests.get_user_id('mod'), 'moderator');

select tests.authenticate_as('cli');
select public.complete_onboarding('individual', 'Cli', null, true, true, false);
reset role;
select tests.authenticate_as('lain');
select public.complete_onboarding('individual', 'Lain', null, true, true, false);
reset role;
select tests.authenticate_as('wrk');
select public.complete_onboarding('individual', 'Wrk', null, true, false, true);
reset role;
select tests.authenticate_as('pos');
select public.complete_onboarding('individual', 'Pos', null, true, true, false);
reset role;
select tests.authenticate_as('mod', null, 'aal2');
select public.complete_onboarding('individual', 'Mod', null, true, true, false);
reset role;

select set_config('t.digital', (select id::text from public.categories where slug = 'digital-kreatif'), true);
select set_config('t.rumah', (select id::text from public.categories where slug = 'rumah-perbaikan'), true);
select set_config('t.foto', (select id::text from public.skills where slug = 'fotografi'), true);
select set_config('t.pipa', (select id::text from public.skills where slug = 'perbaikan-pipa-ringan'), true);
select set_config('t.area', (select id::text from public.service_areas where slug = 'balikpapan-selatan-sepinggan'), true);

-- A remote photo gig with the given budget/schedule (defaults: fixed 150 000,
-- deadline in 3 days).
create function pg_temp.remote_gig(
  p_id uuid default null, p_title text default 'Foto produk toko',
  p_budget_type public.gig_budget_type default 'fixed', p_min bigint default 150000, p_max bigint default 150000,
  p_strict boolean default false, p_sched public.gig_schedule_type default 'deadline',
  p_starts timestamptz default null, p_ends timestamptz default null,
  p_deadline timestamptz default now() + interval '3 days'
) returns uuid language sql as $$
  select public.save_gig(p_id, current_setting('t.digital')::uuid, p_title,
    'Butuh foto produk untuk katalog online toko kami.', null, 'remote',
    p_budget_type, p_min, p_max, p_strict, p_sched, p_starts, p_ends, p_deadline,
    null, null, null, array[current_setting('t.foto')::uuid]);
$$;
-- An in-person plumbing gig.
create function pg_temp.physical_gig(
  p_id uuid default null, p_area uuid default null, p_radius integer default null, p_address text default null
) returns uuid language sql as $$
  select public.save_gig(p_id, current_setting('t.rumah')::uuid, 'Perbaiki keran bocor',
    'Keran di dapur bocor dan perlu diperbaiki segera.', 'Keran tidak bocor lagi', 'physical',
    'range', 50000, 150000, true, 'at', now() + interval '2 days', null, null,
    p_area, p_radius, p_address, array[current_setting('t.pipa')::uuid]);
$$;
grant execute on function pg_temp.remote_gig(uuid, text, public.gig_budget_type, bigint, bigint, boolean,
  public.gig_schedule_type, timestamptz, timestamptz, timestamptz) to authenticated;
grant execute on function pg_temp.physical_gig(uuid, uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Create and publish
-- ---------------------------------------------------------------------------
select tests.authenticate_as('cli');
select set_config('t.g1', pg_temp.remote_gig()::text, true);
select is((select status from public.gig_requests where id = current_setting('t.g1')::uuid),
  'draft'::public.gig_status, 'new gigs are drafts');
select lives_ok($$ select public.set_gig_status(current_setting('t.g1')::uuid, 'open') $$, 'a remote gig publishes without a location');
select ok((select published_at is not null and matching_mode = 'manual' from public.gig_requests
  where id = current_setting('t.g1')::uuid), 'published gigs record when, and are manual (until M16)');
select is((select effective_status from public.get_my_gigs(current_setting('t.g1')::uuid)),
  'open'::public.gig_status, 'get_my_gigs shows it open');

select set_config('t.g2', pg_temp.physical_gig()::text, true);
select throws_ok($$ select public.set_gig_status(current_setting('t.g2')::uuid, 'open') $$,
  '22023', 'PHYSICAL_REQUIRES_LOCATION', 'an in-person gig cannot publish without a location');
select lives_ok($$ select pg_temp.physical_gig(current_setting('t.g2')::uuid, current_setting('t.area')::uuid,
  10000, 'Jl. Contoh No. 1, RT 02') $$, 'adding the kelurahan, radius and address');
select is((select search_radius_m || ' ' || address_text from public.gig_locations where gig_id = current_setting('t.g2')::uuid),
  '10000 Jl. Contoh No. 1, RT 02', 'the owner reads the location (without the point)');
select lives_ok($$ select public.set_gig_status(current_setting('t.g2')::uuid, 'open') $$, 'then it publishes');
select is((select area_label from public.gig_requests where id = current_setting('t.g2')::uuid),
  'Balikpapan Selatan', 'only the kecamatan is kept as the area label');
select throws_ok($$ select task_point from public.gig_locations $$, '42501', null,
  'nobody, not even the owner, can read the stored point');

-- ---------------------------------------------------------------------------
-- Validation
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.save_gig(null, current_setting('t.digital')::uuid, 'Foto produk',
  'Butuh foto produk untuk katalog online.', null, 'remote', 'negotiable', null, null, false, 'flexible',
  null, null, null, current_setting('t.area')::uuid, 5000, null, array[current_setting('t.foto')::uuid]) $$,
  '22023', 'INVALID_LOCATION', 'remote gigs have no location');
select throws_ok($$ select pg_temp.physical_gig(null, current_setting('t.area')::uuid, 7000) $$,
  '22023', 'INVALID_LOCATION', 'only the allowed radii');
select throws_ok($$ select pg_temp.physical_gig(null, null, null, 'Jl. Tanpa Area') $$,
  '22023', 'INVALID_LOCATION', 'an address needs an area');
select throws_ok($$ select pg_temp.physical_gig(null, gen_random_uuid(), 5000) $$,
  '22023', 'INVALID_LOCATION', 'unknown areas are refused');
select throws_ok($$ select pg_temp.physical_gig(null, current_setting('t.area')::uuid, 5000, E'Jl. Palsu\u202eNo. 9') $$,
  '22023', 'INVALID_ADDRESS', 'addresses may not contain direction characters');
select throws_ok($$ select pg_temp.physical_gig(null, current_setting('t.area')::uuid, 5000, repeat('a', 301)) $$,
  '22023', 'INVALID_ADDRESS', 'addresses are at most 300 characters');
select throws_ok($$ select pg_temp.remote_gig(null, 'Foto') $$, '22023', 'INVALID_TITLE', 'titles need 5–100 characters');
select throws_ok($$ select pg_temp.remote_gig(null, 'Foto produk', 'fixed', 100000, 120000) $$,
  '22023', 'INVALID_BUDGET', 'a fixed budget is one amount');
select throws_ok($$ select pg_temp.remote_gig(null, 'Foto produk', 'range', 200000, 100000) $$,
  '22023', 'INVALID_BUDGET', 'a range needs min < max');
select throws_ok($$ select pg_temp.remote_gig(null, 'Foto produk', 'negotiable', 100000, null) $$,
  '22023', 'INVALID_BUDGET', 'negotiable has no amount');
select throws_ok($$ select pg_temp.remote_gig(null, 'Foto produk', 'negotiable', null, null, true) $$,
  '22023', 'INVALID_BUDGET', 'strict budget needs a maximum');
select throws_ok($$ select pg_temp.remote_gig(null, 'Foto produk', 'fixed', 999, 999) $$,
  '22023', 'INVALID_BUDGET', 'budgets start at Rp1.000');
select throws_ok($$ select pg_temp.remote_gig(null, 'Foto produk', 'range', 1000, 100000001) $$,
  '22023', 'INVALID_BUDGET', 'budgets end at Rp100.000.000');
select throws_ok($$ select pg_temp.remote_gig(null, 'Foto produk', 'fixed', 150000, 150000, false, 'window',
  now() + interval '2 days', now() + interval '1 day', null) $$,
  '22023', 'INVALID_SCHEDULE', 'a window must end after it starts');
select throws_ok($$ select pg_temp.remote_gig(null, 'Foto produk', 'fixed', 150000, 150000, false, 'at',
  now() + interval '1 day', null, now() + interval '2 days') $$,
  '22023', 'INVALID_SCHEDULE', 'a fixed time has no deadline');
select throws_ok($$ select public.save_gig(null, current_setting('t.digital')::uuid, 'Foto produk',
  'Butuh foto produk untuk katalog online.', null, 'remote', 'negotiable', null, null, false, 'flexible',
  null, null, null, null, null, null, array[current_setting('t.pipa')::uuid]) $$,
  '22023', 'INVALID_SKILLS', 'skills must belong to the gig''s category');
select set_config('t.past', pg_temp.remote_gig(null, 'Foto produk lama', 'fixed', 150000, 150000, false,
  'deadline', null, null, now() - interval '1 day')::text, true);
select throws_ok($$ select public.set_gig_status(current_setting('t.past')::uuid, 'open') $$,
  '22023', 'SCHEDULE_IN_PAST', 'a draft may hold a past date, but cannot publish with it');

-- ---------------------------------------------------------------------------
-- Lazy expiry and transitions
-- ---------------------------------------------------------------------------
reset role;
update public.gig_requests set deadline_at = now() - interval '1 hour' where id = current_setting('t.g1')::uuid;
select tests.authenticate_as('cli');
select is((select status::text || '/' || effective_status::text from public.get_my_gigs(current_setting('t.g1')::uuid)),
  'open/expired', 'an open gig past its deadline counts as expired');
select throws_ok($$ select pg_temp.remote_gig(current_setting('t.g1')::uuid) $$,
  'QJ409', 'GIG_EXPIRED', 'expired gigs cannot be edited');
select throws_ok($$ select public.set_gig_status(current_setting('t.g1')::uuid, 'cancelled', 'bogus') $$,
  '22023', 'INVALID_CANCEL_REASON', 'cancel reasons come from a fixed list');
select lives_ok($$ select public.set_gig_status(current_setting('t.g1')::uuid, 'cancelled', 'changed_plans') $$,
  'but they can be cancelled');
select ok((select status = 'cancelled' and closed_at is not null and cancel_reason = 'changed_plans'
  from public.gig_requests where id = current_setting('t.g1')::uuid), 'cancelling records when and why');
select throws_ok($$ select public.set_gig_status(current_setting('t.g1')::uuid, 'open') $$,
  'QJ409', 'INVALID_TRANSITION', 'cancelled gigs cannot reopen');
select throws_ok($$ select pg_temp.remote_gig(current_setting('t.g1')::uuid) $$,
  'QJ409', 'GIG_CLOSED', 'cancelled gigs cannot be edited');

select set_config('t.flex', pg_temp.remote_gig(null, 'Foto fleksibel', 'negotiable', null, null, false, 'flexible',
  null, null, null)::text, true);
select public.set_gig_status(current_setting('t.flex')::uuid, 'open');
reset role;
update public.gig_requests set published_at = now() - interval '31 days' where id = current_setting('t.flex')::uuid;
select tests.authenticate_as('cli');
select is((select effective_status from public.get_my_gigs(current_setting('t.flex')::uuid)),
  'expired'::public.gig_status, 'an undated gig expires 30 days after publishing');

select lives_ok($$ select public.delete_gig_draft(current_setting('t.past')::uuid) $$, 'drafts can be deleted');
select is((select count(*) from public.gig_requests where id = current_setting('t.past')::uuid)::int, 0, 'and are gone');
select throws_ok($$ select public.delete_gig_draft(current_setting('t.g2')::uuid) $$,
  'QJ409', 'INVALID_TRANSITION', 'published gigs cannot be deleted, only cancelled');
select throws_ok($$ insert into public.gig_requests (client_profile_id, category_id, title, description,
  delivery_mode, budget_type, schedule_type) values (private.current_profile_id(), current_setting('t.digital')::uuid,
  'Judul langsung', 'Deskripsi yang cukup panjang di sini.', 'remote', 'negotiable', 'flexible') $$,
  '42501', null, 'gigs cannot be inserted directly');
select throws_ok($$ update public.gig_requests set title = 'Judul diubah langsung' $$, '42501', null,
  'gigs cannot be updated directly');
reset role;

-- ---------------------------------------------------------------------------
-- OQ-17: with active invitations (simulated; invitations arrive in M11) only
-- the text may change.
-- ---------------------------------------------------------------------------
create or replace function private.gig_has_active_invitations(p_gig_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$ select true; $$;
select tests.authenticate_as('cli');
select lives_ok($$ select public.save_gig(current_setting('t.g2')::uuid, current_setting('t.rumah')::uuid,
  'Perbaiki keran bocor di dapur', 'Keran di dapur bocor dan perlu diperbaiki segera hari ini.', 'Keran tidak bocor lagi',
  'physical', 'range', 50000, 150000, true, 'at',
  (select starts_at from public.gig_requests where id = current_setting('t.g2')::uuid), null, null,
  current_setting('t.area')::uuid, 10000, 'Jl. Contoh No. 1, RT 02', array[current_setting('t.pipa')::uuid]) $$,
  'text edits are allowed while invitations are active');
select throws_ok($$ select public.save_gig(current_setting('t.g2')::uuid, current_setting('t.rumah')::uuid,
  'Perbaiki keran bocor di dapur', 'Keran di dapur bocor dan perlu diperbaiki segera hari ini.', 'Keran tidak bocor lagi',
  'physical', 'range', 50000, 200000, true, 'at',
  (select starts_at from public.gig_requests where id = current_setting('t.g2')::uuid), null, null,
  current_setting('t.area')::uuid, 10000, 'Jl. Contoh No. 1, RT 02', array[current_setting('t.pipa')::uuid]) $$,
  'QJ409', 'GIG_LOCKED', 'but not the budget');
select throws_ok($$ select pg_temp.physical_gig(current_setting('t.g2')::uuid, current_setting('t.area')::uuid,
  25000, 'Jl. Contoh No. 1, RT 02') $$, 'QJ409', 'GIG_LOCKED', 'nor the location');
select throws_ok($$ select pg_temp.physical_gig(current_setting('t.g2')::uuid, current_setting('t.area')::uuid,
  10000, 'Jl. Lain No. 9') $$, 'QJ409', 'GIG_LOCKED', 'nor only the address');
select lives_ok($$ select public.save_gig(current_setting('t.g2')::uuid, current_setting('t.rumah')::uuid,
  'Perbaiki keran bocor di dapur', 'Keran di dapur bocor dan perlu diperbaiki segera hari ini.', 'Keran tidak bocor lagi',
  'physical', 'range', 50000, 150000, true, 'at',
  (select starts_at from public.gig_requests where id = current_setting('t.g2')::uuid), null, null,
  current_setting('t.area')::uuid, 10000, 'Jl. Contoh No. 1, RT 02',
  array[current_setting('t.pipa')::uuid, current_setting('t.pipa')::uuid]) $$,
  'a repeated skill id is the same skill set, not a change');
reset role;
create or replace function private.gig_has_active_invitations(p_gig_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$ select false; $$;

-- ---------------------------------------------------------------------------
-- Security review (M9): started windows, far-future dates, draft cap
-- ---------------------------------------------------------------------------
select tests.authenticate_as('cli');
select set_config('t.win', pg_temp.remote_gig(null, 'Foto acara sehari', 'fixed', 150000, 150000, false, 'window',
  now() + interval '1 hour', now() + interval '1 day', null)::text, true);
select public.set_gig_status(current_setting('t.win')::uuid, 'open');
reset role;
update public.gig_requests set starts_at = now() - interval '1 hour' where id = current_setting('t.win')::uuid;
select tests.authenticate_as('cli');
select lives_ok($$ select pg_temp.remote_gig(current_setting('t.win')::uuid, 'Foto acara sehari penuh', 'fixed', 150000, 150000,
  false, 'window', (select starts_at from public.gig_requests where id = current_setting('t.win')::uuid),
  (select ends_at from public.gig_requests where id = current_setting('t.win')::uuid), null) $$,
  'an open window gig can still be edited after it starts, until it ends');
select set_config('t.far', pg_temp.remote_gig(null, 'Foto tahun depan', 'fixed', 150000, 150000, false, 'deadline',
  null, null, now() + interval '400 days')::text, true);
select throws_ok($$ select public.set_gig_status(current_setting('t.far')::uuid, 'open') $$,
  '22023', 'SCHEDULE_TOO_FAR', 'dates more than gig_max_schedule_days ahead cannot be published');
reset role;
update public.app_config set value = '1' where key = 'gig_max_drafts_per_client';
select tests.authenticate_as('pos');
select set_config('t.p_draft', pg_temp.remote_gig()::text, true);
select throws_ok($$ select pg_temp.remote_gig() $$, '22023', 'GIG_DRAFT_LIMIT_REACHED',
  'drafts are capped too');
reset role;
update public.app_config set value = '20' where key = 'gig_max_drafts_per_client';

-- ---------------------------------------------------------------------------
-- Visibility: owner only (and moderators, without the location)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('lain');
select is((select count(*) from public.gig_requests where client_profile_id <> private.current_profile_id())::int, 0,
  'other users see none of someone else''s gigs');
select is((select count(*) from public.gig_locations)::int, 0, 'nor their locations');
select is((select count(*) from public.gig_request_skills)::int, 0, 'nor their skills');
select is((select count(*) from public.get_my_gigs(current_setting('t.g2')::uuid))::int, 0,
  'get_my_gigs returns only the caller''s gigs');
select throws_ok($$ select pg_temp.remote_gig(current_setting('t.g2')::uuid) $$, 'P0002', 'GIG_NOT_FOUND',
  'nobody else can edit a gig');
select throws_ok($$ select public.set_gig_status(current_setting('t.g2')::uuid, 'cancelled') $$, 'P0002', 'GIG_NOT_FOUND',
  'or cancel it');
select throws_ok($$ select public.delete_gig_draft(current_setting('t.p_draft')::uuid) $$, 'P0002', 'GIG_NOT_FOUND',
  'or delete someone else''s draft');
reset role;
select tests.authenticate_as_anon();
select throws_ok($$ select count(*) from public.gig_requests $$, '42501', null, 'signed-out visitors cannot read gigs');
select throws_ok($$ select public.get_my_gigs() $$, '42501', null, 'or call the gig functions');
reset role;
select tests.authenticate_as('mod', null, 'aal2');
select ok((select count(*) from public.gig_requests where id = current_setting('t.g2')::uuid) = 1, 'moderators can read gigs');
select is((select count(*) from public.gig_locations where gig_id = current_setting('t.g2')::uuid)::int, 0,
  'but not their private locations');
reset role;

-- ---------------------------------------------------------------------------
-- Who may create, and limits
-- ---------------------------------------------------------------------------
select tests.authenticate_as('wrk');
select throws_ok($$ select pg_temp.remote_gig() $$, '42501', 'CLIENT_NOT_ENABLED', 'only client profiles create gigs');
reset role;

update public.app_config set value = '1' where key = 'gig_max_open_per_client';
select tests.authenticate_as('pos');
select set_config('t.p1', pg_temp.remote_gig()::text, true);
select set_config('t.p2', pg_temp.remote_gig()::text, true);
select public.set_gig_status(current_setting('t.p1')::uuid, 'open');
select throws_ok($$ select public.set_gig_status(current_setting('t.p2')::uuid, 'open') $$,
  '22023', 'GIG_LIMIT_REACHED', 'at most gig_max_open_per_client open gigs');
reset role;
update public.app_config set value = '10' where key = 'gig_max_open_per_client';

update public.profiles set contact_verified_at = null where owner_user_id = tests.get_user_id('pos');
select tests.authenticate_as('pos');
select throws_ok($$ select public.set_gig_status(current_setting('t.p2')::uuid, 'open') $$,
  'QJ403', 'EMAIL_NOT_CONFIRMED', 'publishing requires a confirmed email');
reset role;

update public.app_config set value = '1' where key = 'gig_writes_per_hour';
select tests.authenticate_as('lain');
select pg_temp.remote_gig();
select throws_ok($$ select pg_temp.remote_gig() $$, 'QJ429', 'RATE_LIMITED', 'gig changes are rate limited');
reset role;
update public.app_config set value = '60' where key = 'gig_writes_per_hour';

update public.profiles set status = 'suspended' where owner_user_id = tests.get_user_id('lain');
select tests.authenticate_as('lain');
select throws_ok($$ select pg_temp.remote_gig() $$, '42501', 'PROFILE_NOT_ACTIVE', 'suspended users cannot create gigs');
reset role;

select * from finish();
rollback;
