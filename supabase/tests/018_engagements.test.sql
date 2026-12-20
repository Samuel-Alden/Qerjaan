-- M13: agreement terms and engagement creation (ENG-01, ENG-02, OQ-3, OQ-6, OQ-19).
begin;
select plan(42);

insert into public.service_areas (slug, city, district, name, centre)
select v.slug, 'Kota Uji', 'Kecamatan Uji', v.name,
       extensions.st_project(extensions.st_setsrid(extensions.st_makepoint(116.9, -1.25), 4326)::extensions.geography,
                             v.metres, radians(90))
from (values ('e-client', 'Titik klien', 0), ('e-near', 'Uji 2 km', 2000)) as v (slug, name, metres);

select set_config('t.rumah', (select id::text from public.categories where slug = 'rumah-perbaikan'), true);
select set_config('t.pipa', (select id::text from public.skills where slug = 'perbaikan-pipa-ringan'), true);

create function pg_temp.worker(p_user text)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  perform tests.create_user(p_user);
  perform tests.authenticate_as(p_user);
  perform public.complete_onboarding('individual', 'E ' || p_user, null, true, false, true);
  perform public.set_my_skills(array[current_setting('t.pipa')::uuid]);
  perform public.set_my_service_area((select id from public.service_areas where slug = 'e-near'), 10000);
  perform public.set_my_worker_settings(true, true, true);
  select id into v_id from public.profiles where display_name = 'E ' || p_user;
  reset role;
  return v_id;
end $$;

create function pg_temp.gig() returns uuid language plpgsql as $$
declare v_id uuid;
begin
  v_id := public.save_gig(null, current_setting('t.rumah')::uuid, 'Perbaiki keran bocor',
    'Keran di dapur bocor dan perlu diperbaiki segera.', null, 'physical',
    'range', 50000, 200000, false, 'at', now() + interval '2 days', null, null,
    (select id from public.service_areas where slug = 'e-client'), 10000, 'Jl. Kontrak No. 5',
    array[current_setting('t.pipa')::uuid]);
  perform public.set_gig_status(v_id, 'open');
  return v_id;
end $$;

-- Reads rows as the test owner (the API has no table access).
create function pg_temp.inv_status(p_id uuid) returns text
language sql security definer set search_path = '' as $$ select status::text from public.invitations where id = p_id $$;
create function pg_temp.gig_status(p_id uuid) returns text
language sql security definer set search_path = '' as $$ select status::text from public.gig_requests where id = p_id $$;
grant execute on function pg_temp.inv_status(uuid), pg_temp.gig_status(uuid) to authenticated;

select tests.create_user('ecli');
select tests.authenticate_as('ecli');
select public.complete_onboarding('individual', 'E ecli', null, true, true, false);
reset role;
select tests.create_user('eout');
select tests.authenticate_as('eout');
select public.complete_onboarding('individual', 'E eout', null, true, true, true);
reset role;
select set_config('t.w1', pg_temp.worker('ew1')::text, true);
select set_config('t.w2', pg_temp.worker('ew2')::text, true);

select tests.authenticate_as('ecli');
select set_config('t.gig', pg_temp.gig()::text, true);
select set_config('t.i1', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w1')::uuid)::text, true);
select set_config('t.i2', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w2')::uuid)::text, true);
reset role;
select tests.authenticate_as('ew1');
select public.respond_invitation(current_setting('t.i1')::uuid, true);
reset role;

create function pg_temp.propose(p_inv text, p_type public.agreement_price_type, p_price bigint,
  p_hours integer default null, p_due timestamptz default now() + interval '3 days',
  p_scope text default 'Memperbaiki keran dapur yang bocor dan memeriksa pipa.')
returns integer language sql as $$
  select public.propose_terms(current_setting(p_inv)::uuid, p_scope, 'Keran tidak bocor',
    p_type, p_price, p_hours, p_due, 'Tunai setelah selesai');
$$;
grant execute on function pg_temp.propose(text, public.agreement_price_type, bigint, integer, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Proposing
-- ---------------------------------------------------------------------------
select tests.authenticate_as('ew2');
select throws_ok($$ select pg_temp.propose('t.i2', 'fixed', 100000) $$, 'QJ409', 'INVALID_TRANSITION',
  'no terms before the worker accepts');
reset role;
select tests.authenticate_as('eout');
select throws_ok($$ select pg_temp.propose('t.i1', 'fixed', 100000) $$, 'P0002', 'INVITATION_NOT_FOUND',
  'outsiders cannot propose');
reset role;

select tests.authenticate_as('ew1');
select is(pg_temp.propose('t.i1', 'fixed', 120000), 1, 'the worker proposes version 1');
select throws_ok($$ select pg_temp.propose('t.i1', 'fixed', 120000, null, now() + interval '3 days', 'Pendek') $$,
  '22023', 'INVALID_SCOPE', 'the scope needs some detail');
select throws_ok($$ select pg_temp.propose('t.i1', 'hourly', 50000) $$, '22023', 'INVALID_HOURS',
  'hourly terms need estimated hours (OQ-19)');
select throws_ok($$ select pg_temp.propose('t.i1', 'fixed', 120000, 3) $$, '22023', 'INVALID_HOURS',
  'fixed terms have no hours');
select throws_ok($$ select pg_temp.propose('t.i1', 'fixed', 120000, null, now() - interval '1 hour') $$,
  '22023', 'INVALID_DUE_DATE', 'the due date is in the future');
select throws_ok($$ select pg_temp.propose('t.i1', 'fixed', 500) $$, '22023', 'INVALID_PRICE', 'prices follow the bounds');
select throws_ok($$ select pg_temp.propose('t.i1', 'hourly', 1000000, 200) $$, '22023', 'INVALID_PRICE',
  'the estimated hourly total follows the bounds too');
select throws_ok($$ select public.confirm_terms(current_setting('t.i1')::uuid, 1) $$, 'QJ409', 'ALREADY_CONFIRMED',
  'proposing counts as the proposer''s confirmation');
reset role;

select tests.authenticate_as('ecli');
select throws_ok($$ select public.confirm_terms(current_setting('t.i1')::uuid, 2) $$, 'QJ409', 'TERMS_OUTDATED',
  'a version that does not exist cannot be confirmed');
select is(pg_temp.propose('t.i1', 'hourly', 50000, 3), 2, 'the client counter-proposes version 2 (hourly)');
select is((select jsonb_array_length(terms) from public.get_agreement(current_setting('t.i1')::uuid)), 2,
  'both versions are kept');
reset role;
select is((select count(*)::int from public.engagements where invitation_id = current_setting('t.i1')::uuid), 0,
  'one confirmation never creates an engagement');

select tests.authenticate_as('ew1');
select throws_ok($$ select public.confirm_terms(current_setting('t.i1')::uuid, 1) $$, 'QJ409', 'TERMS_OUTDATED',
  'confirming a stale version fails');
select set_config('t.e1', public.confirm_terms(current_setting('t.i1')::uuid, 2)::text, true);
select ok(current_setting('t.e1') <> '', 'confirming the latest version creates the engagement (ENG-01)');
select is((select status::text || '|' || price_type::text || '|' || price_idr || '|' || estimated_hours || '|' || payment_arrangement
  from public.get_my_engagements(current_setting('t.e1')::uuid)), 'confirmed|hourly|50000|3|Tunai setelah selesai',
  'the engagement freezes the confirmed terms (ENG-02)');
select is((select address_text from public.get_my_engagements(current_setting('t.e1')::uuid)), 'Jl. Kontrak No. 5',
  'the worker sees the address');
select throws_ok($$ select public.confirm_terms(current_setting('t.i1')::uuid, 2) $$, 'QJ409', 'INVALID_TRANSITION',
  'a converted invitation cannot be confirmed again');
select throws_ok($$ select count(*) from public.engagements $$, '42501', null, 'no direct reads of engagements');
select throws_ok($$ insert into public.engagements (invitation_id, gig_id, client_profile_id, worker_profile_id,
    terms_id, terms_version, scope, price_type, price_idr, due_at, delivery_mode)
  select invitation_id, current_setting('t.gig')::uuid, current_setting('t.w1')::uuid, current_setting('t.w1')::uuid,
    gen_random_uuid(), 1, 'x', 'fixed', 1, now(), 'remote' from (select current_setting('t.i1')::uuid as invitation_id) s $$,
  '42501', null, 'a direct insert into engagements is denied');
reset role;

select is(pg_temp.inv_status(current_setting('t.i1')::uuid), 'converted', 'the invitation is converted');
select is(pg_temp.gig_status(current_setting('t.gig')::uuid), 'filled', 'the gig is filled');
select is(pg_temp.inv_status(current_setting('t.i2')::uuid), 'closed', 'the gig''s other invitations close (OQ-3)');
select is((select count(*)::int from public.engagement_events
  where engagement_id = current_setting('t.e1')::uuid and to_status = 'confirmed'
    and actor_profile_id = current_setting('t.w1')::uuid), 1, 'the creation is logged with who confirmed last');
select throws_ok($$ insert into public.engagements (invitation_id, gig_id, client_profile_id, worker_profile_id,
    terms_id, terms_version, scope, price_type, price_idr, due_at, delivery_mode)
  select current_setting('t.i2')::uuid, current_setting('t.gig')::uuid, client_profile_id, current_setting('t.w2')::uuid,
    terms_id, 1, 'x', 'fixed', 1, now() + interval '1 day', 'physical'
  from public.engagements where id = current_setting('t.e1')::uuid $$,
  '23505', null, 'a second live engagement for the same gig is rejected');

select tests.authenticate_as('ecli');
select is((select count(*)::int from public.get_my_engagements()), 1, 'the client sees the engagement');
select is((select my_role || '|' || other_display_name from public.get_my_engagements(current_setting('t.e1')::uuid)),
  'client|E ew1', 'with their role and the worker');
reset role;
select tests.authenticate_as('eout');
select is((select count(*)::int from public.get_my_engagements(current_setting('t.e1')::uuid)), 0,
  'an unrelated user cannot read the engagement');
select is((select count(*)::int from public.get_agreement(current_setting('t.i1')::uuid)), 0,
  'nor the agreement');
reset role;

-- After an engagement ends, neither view releases the address (security review).
update public.engagements set status = 'cancelled', cancelled_at = now() where id = current_setting('t.e1')::uuid;
select tests.authenticate_as('ew1');
select is((select address_text from public.get_my_engagements(current_setting('t.e1')::uuid)), null,
  'a cancelled engagement no longer shows the address');
select is((select address_text from public.get_invitation(current_setting('t.i1')::uuid)), null,
  'nor does the converted invitation');
reset role;
update public.engagements set status = 'confirmed', cancelled_at = null where id = current_setting('t.e1')::uuid;

-- Strict budget, the version cap and expired gigs (security review).
select set_config('t.w3', pg_temp.worker('ew3')::text, true);
select tests.authenticate_as('ecli');
select set_config('t.gig3', public.save_gig(null, current_setting('t.rumah')::uuid, 'Perbaiki keran bocor',
  'Keran di dapur bocor dan perlu diperbaiki segera.', null, 'physical',
  'range', 50000, 100000, true, 'at', now() + interval '2 days', null, null,
  (select id from public.service_areas where slug = 'e-client'), 10000, null,
  array[current_setting('t.pipa')::uuid])::text, true);
select public.set_gig_status(current_setting('t.gig3')::uuid, 'open');
select set_config('t.i4', public.create_invitation(current_setting('t.gig3')::uuid, current_setting('t.w3')::uuid)::text, true);
reset role;
select tests.authenticate_as('ew3');
select public.respond_invitation(current_setting('t.i4')::uuid, true);
select throws_ok($$ select pg_temp.propose('t.i4', 'fixed', 150000) $$, '22023', 'OVER_STRICT_BUDGET',
  'a strict budget bounds the agreed price');
select throws_ok($$ select pg_temp.propose('t.i4', 'hourly', 40000, 3) $$, '22023', 'OVER_STRICT_BUDGET',
  'and the estimated hourly total');
select is(pg_temp.propose('t.i4', 'fixed', 90000), 1, 'within the strict budget is fine');
reset role;
update public.app_config set value = '1' where key = 'terms_max_versions';
select tests.authenticate_as('ew3');
select throws_ok($$ select pg_temp.propose('t.i4', 'fixed', 95000) $$, '22023', 'TERMS_LIMIT_REACHED',
  'the number of versions is capped');
reset role;
update public.app_config set value = '20' where key = 'terms_max_versions';
update public.gig_requests set starts_at = now() - interval '1 hour' where id = current_setting('t.gig3')::uuid;
select tests.authenticate_as('ecli');
select throws_ok($$ select public.confirm_terms(current_setting('t.i4')::uuid, 1) $$, 'QJ409', 'GIG_NOT_OPEN',
  'terms cannot be confirmed once the gig''s date has passed');
reset role;

-- ---------------------------------------------------------------------------
-- OQ-6: terms must be agreed within 24 hours of acceptance
-- ---------------------------------------------------------------------------
select tests.authenticate_as('ecli');
select set_config('t.gig2', pg_temp.gig()::text, true);
select set_config('t.i3', public.create_invitation(current_setting('t.gig2')::uuid, current_setting('t.w2')::uuid)::text, true);
reset role;
select tests.authenticate_as('ew2');
select public.respond_invitation(current_setting('t.i3')::uuid, true);
reset role;
update public.invitations set responded_at = now() - interval '25 hours' where id = current_setting('t.i3')::uuid;
select tests.authenticate_as('ew2');
select throws_ok($$ select pg_temp.propose('t.i3', 'fixed', 100000) $$, 'QJ409', 'TERMS_EXPIRED',
  'after 24 hours without terms, nothing can be proposed');
select is((select invitation_status::text from public.get_agreement(current_setting('t.i3')::uuid)), 'abandoned',
  'the invitation shows as abandoned');
select is((select address_text from public.get_invitation(current_setting('t.i3')::uuid)), null,
  'and the address is hidden again');
reset role;

-- ---------------------------------------------------------------------------
-- OQ-24 (recommended): a block cancels the pair's engagement
-- ---------------------------------------------------------------------------
select tests.authenticate_as('ew1');
select public.block_profile((select id from public.profiles where display_name = 'E ecli'));
select is((select count(*)::int from public.get_my_engagements()), 0, 'blocked pairs no longer see the engagement');
reset role;
select is((select status::text || '|' || cancel_reason from public.engagements where id = current_setting('t.e1')::uuid),
  'cancelled|blocked', 'a block cancels the active engagement');

select * from finish();
rollback;
