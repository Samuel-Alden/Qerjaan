-- M11: manual invitations (GIG-04, GIG-05, GIG-08, OQ-2, OQ-3, OQ-17).
begin;
select plan(57);

insert into public.service_areas (slug, city, district, name, centre)
select v.slug, 'Kota Uji', 'Kecamatan Uji', v.name,
       extensions.st_project(extensions.st_setsrid(extensions.st_makepoint(116.9, -1.25), 4326)::extensions.geography,
                             v.metres, radians(90))
from (values ('i-client', 'Titik klien', 0),
             ('i-near', 'Uji 3 km', 3000),
             ('i-far', 'Uji 20 km', 20000)) as v (slug, name, metres);

select set_config('t.rumah', (select id::text from public.categories where slug = 'rumah-perbaikan'), true);
select set_config('t.pipa', (select id::text from public.skills where slug = 'perbaikan-pipa-ringan'), true);

create function pg_temp.worker(p_user text, p_area text, p_radius integer)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  perform tests.create_user(p_user);
  perform tests.authenticate_as(p_user);
  perform public.complete_onboarding('individual', 'I ' || p_user, null, true, false, true);
  perform public.set_my_skills(array[current_setting('t.pipa')::uuid]);
  perform public.set_my_service_area((select id from public.service_areas where slug = p_area), p_radius);
  perform public.set_my_worker_settings(true, true, true);
  select id into v_id from public.profiles where display_name = 'I ' || p_user;
  reset role;
  return v_id;
end $$;

select tests.create_user('icli');
select tests.authenticate_as('icli');
select public.complete_onboarding('individual', 'I icli', null, true, true, false);
reset role;
select tests.create_user('ilain');
select tests.authenticate_as('ilain');
select public.complete_onboarding('individual', 'I ilain', null, true, true, false);
reset role;

select set_config('t.w1', pg_temp.worker('iw1', 'i-near', 10000)::text, true);
select set_config('t.w2', pg_temp.worker('iw2', 'i-near', 10000)::text, true);
select set_config('t.w3', pg_temp.worker('iw3', 'i-near', 10000)::text, true);
select set_config('t.w4', pg_temp.worker('iw4', 'i-near', 10000)::text, true);
select set_config('t.wfar', pg_temp.worker('iwfar', 'i-far', 5000)::text, true);
select set_config('t.wblk', pg_temp.worker('iwblk', 'i-near', 10000)::text, true);

-- A listing of iw2's, for the listing path.
select tests.authenticate_as('iw2');
select set_config('t.l2', public.save_listing(null, current_setting('t.rumah')::uuid, 'Perbaikan pipa cepat',
  'Deskripsi layanan uji yang cukup panjang.', 'physical', 'fixed', 120000, null,
  array[current_setting('t.pipa')::uuid])::text, true);
select public.set_listing_status(current_setting('t.l2')::uuid, 'active');
reset role;

-- Reads one invitation row as the test owner (the API has no table access).
create function pg_temp.inv(p_id uuid) returns setof public.invitations
language sql security definer set search_path = '' as $$
  select * from public.invitations where id = p_id
$$;
grant execute on function pg_temp.inv(uuid) to authenticated;

-- The client's open in-person gig with a private address.
create function pg_temp.save(p_id uuid, p_max bigint)
returns uuid language sql as $$
  select public.save_gig(p_id, current_setting('t.rumah')::uuid, 'Perbaiki keran bocor',
    'Keran di dapur bocor dan perlu diperbaiki segera.', null, 'physical',
    'range', 50000, p_max, false, 'at', now() + interval '2 days', null, null,
    (select id from public.service_areas where slug = 'i-client'), 10000, 'Jl. Rahasia No. 1',
    array[current_setting('t.pipa')::uuid]);
$$;
grant execute on function pg_temp.save(uuid, bigint) to authenticated;

select tests.authenticate_as('icli');
select set_config('t.gig', pg_temp.save(null, 150000)::text, true);
select public.set_gig_status(current_setting('t.gig')::uuid, 'open');

-- ---------------------------------------------------------------------------
-- Inviting
-- ---------------------------------------------------------------------------
select set_config('t.i1', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w1')::uuid,
  'Bisa datang Sabtu pagi?', 100000)::text, true);
select is((select status from pg_temp.inv(current_setting('t.i1')::uuid)),
  'pending'::public.invitation_status, 'the gig owner invites an eligible worker');
select ok((select expires_at between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute'
  from pg_temp.inv(current_setting('t.i1')::uuid)), 'manual invitations expire after 24 hours');
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w1')::uuid) $$,
  'QJ409', 'INVITATION_EXISTS', 'no second active invitation for the same worker (GIG-08)');
select is(public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.wfar')::uuid), null,
  'ineligible workers cannot be invited (null, so the attempt stays counted)');
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w2')::uuid, e'Halo\u200b') $$,
  '22023', 'INVALID_NOTE', 'notes reject hidden characters');
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w2')::uuid, null, 500) $$,
  '22023', 'INVALID_PRICE', 'proposed prices follow the budget bounds');
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w3')::uuid, null, null,
  current_setting('t.l2')::uuid) $$, '22023', 'INVALID_LISTING', 'a listing must belong to the invited worker');
select set_config('t.i2', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w2')::uuid,
  null, null, current_setting('t.l2')::uuid)::text, true);
select is((select listing_id from pg_temp.inv(current_setting('t.i2')::uuid)),
  current_setting('t.l2')::uuid, 'invitations can come through the worker''s listing');
select set_config('t.i3', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w3')::uuid)::text, true);
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w4')::uuid) $$,
  '22023', 'INVITATION_LIMIT_REACHED', 'at most 3 active invitations per gig (OQ-3)');

-- OQ-17: key fields lock while invitations are active.
select throws_ok($$ select pg_temp.save(current_setting('t.gig')::uuid, 200000) $$,
  'QJ409', 'GIG_LOCKED', 'the budget cannot change while invitations are active');
reset role;

-- A worker who blocked the client gets the same neutral answer.
select tests.authenticate_as('iwblk');
select public.block_profile((select id from public.profiles where display_name = 'I icli'));
reset role;
select tests.authenticate_as('ilain');
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w4')::uuid) $$,
  'P0002', 'GIG_NOT_FOUND', 'only the gig owner can invite');
reset role;

-- ---------------------------------------------------------------------------
-- What the worker sees
-- ---------------------------------------------------------------------------
select tests.authenticate_as('iw1');
select is((select address_text from public.get_invitation(current_setting('t.i1')::uuid)), null,
  'the address is hidden before acceptance (OQ-2)');
select is((select area_name from public.get_invitation(current_setting('t.i1')::uuid)), null,
  'and so is the kelurahan');
select is((select distance_band || '|' || area_label || '|' || note || '|' || proposed_price_idr
  from public.get_invitation(current_setting('t.i1')::uuid)),
  'lte5|Kecamatan Uji|Bisa datang Sabtu pagi?|100000', 'the worker sees the band, kecamatan, note and price');
select ok(pg_get_function_result('public.get_invitation(uuid)'::regprocedure) !~* 'geography|geometry|point|lat|lng|metre',
  'no coordinates or metres');
select is((select count(*)::int from public.get_my_invitations()), 1, 'the invitation is in the worker''s inbox');
select is((select count(*)::int from public.gig_requests), 0, 'invited workers still cannot read the gig table');
select throws_ok($$ select count(*) from public.invitations $$, '42501', null,
  'no direct table reads, even of one''s own invitations (blocks and close reasons stay hidden)');
reset role;

select tests.authenticate_as('iw2');
select is((select count(*)::int from public.get_invitation(current_setting('t.i1')::uuid)), 0,
  'other workers cannot read an invitation');
select throws_ok($$ select public.respond_invitation(current_setting('t.i1')::uuid, true) $$,
  'P0002', 'INVITATION_NOT_FOUND', 'worker B cannot accept worker A''s invitation');
reset role;
select tests.authenticate_as('icli');
select throws_ok($$ select public.respond_invitation(current_setting('t.i1')::uuid, true) $$,
  'P0002', 'INVITATION_NOT_FOUND', 'the client cannot accept their own invitation');
reset role;
select tests.authenticate_as('ilain');
select throws_ok($$ select * from public.get_gig_invitations(current_setting('t.gig')::uuid) $$,
  'P0002', 'GIG_NOT_FOUND', 'outsiders cannot list a gig''s invitations');
reset role;
select tests.authenticate_as_anon();
select throws_ok($$ select count(*) from public.invitations $$, '42501', null, 'anon cannot read invitations');
reset role;

-- ---------------------------------------------------------------------------
-- Responding
-- ---------------------------------------------------------------------------
select tests.authenticate_as('iw1');
select throws_ok($$ select public.respond_invitation(current_setting('t.i1')::uuid, true, 'too_far') $$,
  '22023', 'INVALID_ARGUMENT', 'accepting takes no decline reason');
select lives_ok($$ select public.respond_invitation(current_setting('t.i1')::uuid, true) $$, 'the invited worker accepts');
select is((select address_text from public.get_invitation(current_setting('t.i1')::uuid)), 'Jl. Rahasia No. 1',
  'after accepting, the worker sees the address');
select is((select area_name from public.get_invitation(current_setting('t.i1')::uuid)), 'Titik klien',
  'and the kelurahan');
select throws_ok($$ select public.respond_invitation(current_setting('t.i1')::uuid, false) $$,
  'QJ409', 'INVALID_TRANSITION', 'an accepted invitation cannot be declined');
reset role;

select tests.authenticate_as('iw2');
select lives_ok($$ select public.respond_invitation(current_setting('t.i2')::uuid, false, 'too_far') $$,
  'workers decline with a reason');
reset role;

select tests.authenticate_as('icli');
select is((select status::text || '|' || coalesce(decline_reason::text, '-') from public.get_gig_invitations(current_setting('t.gig')::uuid)
  where id = current_setting('t.i2')::uuid), 'declined|too_far', 'the client sees the decline reason');
select throws_ok($$ select public.withdraw_invitation(current_setting('t.i1')::uuid) $$,
  'QJ409', 'INVALID_TRANSITION', 'an accepted invitation cannot be withdrawn');
select lives_ok($$ select public.withdraw_invitation(current_setting('t.i3')::uuid) $$, 'the client withdraws a pending invitation');
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w3')::uuid) $$,
  'QJ409', 'INVITATION_COOLDOWN', 'a withdrawn worker cannot be re-invited straight away');
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w2')::uuid) $$,
  'QJ409', 'INVITATION_COOLDOWN', 'nor can one who declined');
select is(public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.wblk')::uuid), null,
  'a blocked pair gets the same neutral answer as any ineligible worker');

-- Expiry (lazy): accept after expires_at is refused and the inbox shows expired.
select set_config('t.i4', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w4')::uuid)::text, true);
reset role;
update public.invitations set expires_at = now() - interval '1 minute' where id = current_setting('t.i4')::uuid;
select tests.authenticate_as('iw4');
select throws_ok($$ select public.respond_invitation(current_setting('t.i4')::uuid, true) $$,
  'QJ409', 'INVITATION_EXPIRED', 'accepting after expiry is refused');
select is((select status from public.get_my_invitations() where id = current_setting('t.i4')::uuid),
  'expired'::public.invitation_status, 'the inbox shows it as expired');
reset role;
select tests.authenticate_as('icli');
select set_config('t.i5', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w4')::uuid)::text, true);
select is((select status from pg_temp.inv(current_setting('t.i4')::uuid)),
  'expired'::public.invitation_status, 'an expired invitation is recorded as expired when the worker is invited again');
reset role;

-- A block closes open invitations and removes them from the inbox.
select tests.authenticate_as('iw4');
select public.block_profile((select id from public.profiles where display_name = 'I icli'));
select is((select count(*)::int from public.get_my_invitations()), 0, 'invitations from blocked people leave the inbox');
reset role;
select is((select status::text || '|' || closed_reason from pg_temp.inv(current_setting('t.i5')::uuid)),
  'closed|blocked', 'a block closes the invitation');

-- Events are logged, with the actor, and not readable through the API.
select is((select count(*)::int from public.invitation_events e
  where e.invitation_id = current_setting('t.i1')::uuid and e.from_status = 'pending' and e.to_status = 'accepted'
    and e.actor_profile_id = current_setting('t.w1')::uuid), 1, 'status changes are logged with who made them');
select tests.authenticate_as('iw1');
select throws_ok($$ select count(*) from public.invitation_events $$, '42501', null, 'events are not readable through the API');
reset role;

-- Hidden gigs disappear for the worker; the address stays hidden.
update public.gig_requests set is_hidden = true where id = current_setting('t.gig')::uuid;
select tests.authenticate_as('iw1');
select is((select count(*)::int from public.get_invitation(current_setting('t.i1')::uuid)), 0,
  'a moderation-hidden gig''s invitation is not shown');
select is((select count(*)::int from public.get_my_invitations()), 0, 'nor listed');
reset role;
update public.gig_requests set is_hidden = false where id = current_setting('t.gig')::uuid;

-- Cancelling the gig closes the accepted invitation; the key fields unlock.
select tests.authenticate_as('icli');
select public.set_gig_status(current_setting('t.gig')::uuid, 'cancelled', 'changed_plans');
reset role;
select is((select status::text || '|' || closed_reason from pg_temp.inv(current_setting('t.i1')::uuid)),
  'closed|gig_closed', 'cancelling the gig closes its open invitations');
select ok(not private.gig_has_active_invitations(current_setting('t.gig')::uuid), 'no active invitations remain');
select tests.authenticate_as('iw1');
select is((select address_text from public.get_invitation(current_setting('t.i1')::uuid)), null,
  'once closed, the address is hidden again');
reset role;

-- Inviting needs an open gig, and is rate limited.
select tests.authenticate_as('icli');
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w2')::uuid) $$,
  'QJ409', 'GIG_NOT_OPEN', 'closed gigs cannot invite');
reset role;
-- Two ineligible attempts (far and blocked workers) were already counted above.
update public.app_config set value = '3' where key = 'invitation_ineligible_per_hour';
select tests.authenticate_as('icli');
select set_config('t.gig2', pg_temp.save(null, 150000)::text, true);
select public.set_gig_status(current_setting('t.gig2')::uuid, 'open');
select is(public.create_invitation(current_setting('t.gig2')::uuid, current_setting('t.wfar')::uuid), null, 'a third ineligible attempt is still answered');
select throws_ok($$ select public.create_invitation(current_setting('t.gig2')::uuid, current_setting('t.wfar')::uuid) $$,
  'QJ429', 'RATE_LIMITED', 'repeated ineligible attempts are rate limited (probing)');
reset role;

-- Either party can release an accepted invitation before terms exist (no hostage slots).
select tests.authenticate_as('icli');
select set_config('t.i6', public.create_invitation(current_setting('t.gig2')::uuid, current_setting('t.w2')::uuid)::text, true);
reset role;
select tests.authenticate_as('iw2');
select public.respond_invitation(current_setting('t.i6')::uuid, true);
select lives_ok($$ select public.release_invitation(current_setting('t.i6')::uuid) $$, 'the worker releases an accepted invitation');
select is((select status from public.get_invitation(current_setting('t.i6')::uuid)), 'abandoned'::public.invitation_status,
  'it is abandoned');
select is((select address_text from public.get_invitation(current_setting('t.i6')::uuid)), null, 'and the address is hidden again');
reset role;
select tests.authenticate_as('ilain');
select throws_ok($$ select public.release_invitation(current_setting('t.i6')::uuid) $$, 'P0002', 'INVITATION_NOT_FOUND',
  'outsiders cannot release');
reset role;
select is((select count(*)::int from public.invitation_events e where e.invitation_id = current_setting('t.i6')::uuid
  and e.to_status = 'abandoned' and e.actor_profile_id = current_setting('t.w2')::uuid), 1, 'the release is logged with its actor');
update public.app_config set value = '1' where key = 'invitation_writes_per_hour';
select tests.authenticate_as('icli');
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w2')::uuid) $$,
  'QJ429', 'RATE_LIMITED', 'invitations are rate limited');
reset role;
select tests.authenticate_as_anon();
select throws_ok($$ select public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w2')::uuid) $$,
  '42501', null, 'anon cannot invite');
reset role;

select * from finish();
rollback;
