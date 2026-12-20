-- M15: in-app notifications (MSG-04, MSG-05).
begin;
select plan(30);

insert into public.service_areas (slug, city, district, name, centre)
select v.slug, 'Kota Uji', 'Kecamatan Uji', v.name,
       extensions.st_project(extensions.st_setsrid(extensions.st_makepoint(116.9, -1.25), 4326)::extensions.geography,
                             v.metres, radians(90))
from (values ('n-client', 'Titik klien', 0), ('n-near', 'Uji 2 km', 2000)) as v (slug, name, metres);

select set_config('t.rumah', (select id::text from public.categories where slug = 'rumah-perbaikan'), true);
select set_config('t.pipa', (select id::text from public.skills where slug = 'perbaikan-pipa-ringan'), true);

create function pg_temp.worker(p_user text)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  perform tests.create_user(p_user);
  perform tests.authenticate_as(p_user);
  perform public.complete_onboarding('individual', 'N ' || p_user, null, true, false, true);
  perform public.set_my_skills(array[current_setting('t.pipa')::uuid]);
  perform public.set_my_service_area((select id from public.service_areas where slug = 'n-near'), 10000);
  perform public.set_my_worker_settings(true, true, true);
  select id into v_id from public.profiles where display_name = 'N ' || p_user;
  reset role;
  return v_id;
end $$;

create function pg_temp.gig() returns uuid language plpgsql as $$
declare v_id uuid;
begin
  v_id := public.save_gig(null, current_setting('t.rumah')::uuid, 'Perbaiki keran bocor',
    'Keran di dapur bocor dan perlu diperbaiki segera.', null, 'physical',
    'range', 50000, 200000, false, 'at', now() + interval '2 days', null, null,
    (select id from public.service_areas where slug = 'n-client'), 10000, 'Jl. Notifikasi No. 1',
    array[current_setting('t.pipa')::uuid]);
  perform public.set_gig_status(v_id, 'open');
  return v_id;
end $$;

-- The types a profile has received, oldest first (as the test owner).
create function pg_temp.types(p_profile uuid) returns text[]
language sql security definer set search_path = '' as $$
  select coalesce(array_agg(type::text order by created_at, id), '{}') from public.notifications
  where recipient_profile_id = p_profile
$$;
grant execute on function pg_temp.types(uuid) to authenticated;

select tests.create_user('ncli');
select tests.authenticate_as('ncli');
select public.complete_onboarding('individual', 'N ncli', null, true, true, false);
reset role;
select set_config('t.cli', (select id::text from public.profiles where display_name = 'N ncli'), true);
select set_config('t.w1', pg_temp.worker('nw1')::text, true);
select set_config('t.w2', pg_temp.worker('nw2')::text, true);
select set_config('t.w3', pg_temp.worker('nw3')::text, true);

select tests.authenticate_as('ncli');
select set_config('t.gig', pg_temp.gig()::text, true);
select set_config('t.i1', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w1')::uuid)::text, true);
select set_config('t.i2', public.create_invitation(current_setting('t.gig')::uuid, current_setting('t.w2')::uuid)::text, true);
reset role;

select is(pg_temp.types(current_setting('t.w1')::uuid), array['invitation_received'], 'a new invitation notifies the worker');

-- The worker reads it directly (Realtime) and through the list.
select tests.authenticate_as('nw1');
select is((select count(*)::int from public.notifications), 1, 'recipients read their own notifications');
select is((select gig_title || '|' || other_display_name || '|' || my_role from public.get_my_notifications()),
  'Perbaiki keran bocor|N ncli|worker', 'the list shows the gig, the other person and the role');
select is(public.count_my_unread_notifications(), 1, 'it counts as unread');
select public.respond_invitation(current_setting('t.i1')::uuid, true);
select public.propose_terms(current_setting('t.i1')::uuid, 'Memperbaiki keran dapur yang bocor dan memeriksa pipa.', null,
  'fixed', 120000, null, now() + interval '3 days', null);
reset role;
select is(pg_temp.types(current_setting('t.cli')::uuid), array['invitation_accepted', 'terms_proposed'],
  'acceptance and a terms proposal notify the client');

select tests.authenticate_as('ncli');
select set_config('t.e1', public.confirm_terms(current_setting('t.i1')::uuid, 1)::text, true);
reset role;
select is(pg_temp.types(current_setting('t.w1')::uuid), array['invitation_received', 'engagement_confirmed'],
  'the other party learns the engagement is confirmed');
select is(pg_temp.types(current_setting('t.w2')::uuid), array['invitation_received', 'invitation_closed'],
  'the gig''s other invited worker learns the invitation closed (OQ-3)');

-- Lifecycle: each step notifies the party who did not act.
select tests.authenticate_as('nw1');
select public.transition_engagement(current_setting('t.e1')::uuid, 'start');
select public.transition_engagement(current_setting('t.e1')::uuid, 'submit_completion');
reset role;
select tests.authenticate_as('ncli');
select public.transition_engagement(current_setting('t.e1')::uuid, 'request_changes');
reset role;
select tests.authenticate_as('nw1');
select public.transition_engagement(current_setting('t.e1')::uuid, 'submit_completion');
reset role;
select tests.authenticate_as('ncli');
select public.transition_engagement(current_setting('t.e1')::uuid, 'confirm_completion');
reset role;
select is((pg_temp.types(current_setting('t.cli')::uuid))[3:],
  array['engagement_started', 'completion_submitted', 'completion_submitted', 'review_requested'],
  'the client hears about the start and each submission');
select is((pg_temp.types(current_setting('t.w1')::uuid))[3:], array['changes_requested', 'engagement_completed', 'review_requested'],
  'the worker hears about the change request and the completion, and both are asked to review (M17)');

-- Decline and withdraw.
select tests.authenticate_as('ncli');
select set_config('t.gig2', pg_temp.gig()::text, true);
select set_config('t.i3', public.create_invitation(current_setting('t.gig2')::uuid, current_setting('t.w2')::uuid)::text, true);
select set_config('t.i4', public.create_invitation(current_setting('t.gig2')::uuid, current_setting('t.w3')::uuid)::text, true);
select public.withdraw_invitation(current_setting('t.i4')::uuid);
reset role;
select tests.authenticate_as('nw2');
select public.respond_invitation(current_setting('t.i3')::uuid, false, 'too_far');
reset role;
select ok((pg_temp.types(current_setting('t.cli')::uuid))[array_length(pg_temp.types(current_setting('t.cli')::uuid), 1)]
  = 'invitation_declined', 'a decline notifies the client');
select is(pg_temp.types(current_setting('t.w3')::uuid), '{}'::text[],
  'an invitation withdrawn before the worker saw it just disappears (no invite/withdraw spam)');
select tests.authenticate_as('ncli');
select set_config('t.i6', (select public.create_invitation(current_setting('t.gig2')::uuid, current_setting('t.w1')::uuid))::text, true);
reset role;
select tests.authenticate_as('nw1');
select public.mark_notifications_read();
reset role;
select tests.authenticate_as('ncli');
select public.withdraw_invitation(current_setting('t.i6')::uuid);
reset role;
select ok('invitation_withdrawn' = any (pg_temp.types(current_setting('t.w1')::uuid)),
  'a withdrawal after the worker saw the invitation is announced');

-- ---------------------------------------------------------------------------
-- Reading, privacy and marking read
-- ---------------------------------------------------------------------------
select is((select count(*)::int from information_schema.columns
  where table_schema = 'public' and table_name = 'notifications' and data_type in ('text', 'jsonb', 'character varying')),
  0, 'notification rows hold no free text (no address or contact details)');
select ok(pg_get_function_result('public.get_my_notifications(integer)'::regprocedure) !~* 'address|phone|geography|point',
  'the list returns no address, contact details or coordinates');

select tests.authenticate_as('nw2');
select is((select count(*)::int from public.notifications where recipient_profile_id = current_setting('t.w1')::uuid), 0,
  'nobody reads someone else''s notifications');
reset role;
select tests.authenticate_as_anon();
select throws_ok($$ select count(*) from public.notifications $$, '42501', null, 'anon cannot read notifications');
reset role;

select tests.authenticate_as('nw1');
select ok(public.count_my_unread_notifications() > 0, 'the worker has unread notifications');
select public.mark_notifications_read(array[(select id from public.get_my_notifications(1))]);
select is(public.count_my_unread_notifications(), (select count(*)::int from public.get_my_notifications() where not is_read),
  'marking one read lowers the count');
select public.mark_notifications_read();
select is(public.count_my_unread_notifications(), 0, 'marking all read clears it');
select throws_ok($$ update public.notifications set read_at = null $$, '42501', null, 'notifications cannot be edited directly');
select throws_ok($$ insert into public.notifications (recipient_profile_id, type, invitation_id)
  values (current_setting('t.w2')::uuid, 'invitation_received', current_setting('t.i1')::uuid) $$,
  '42501', null, 'nor forged');
select throws_ok($$ select public.mark_notifications_read(array_fill(gen_random_uuid(), array[101])) $$,
  '22023', 'INVALID_ARGUMENT', 'at most 100 ids at once');
reset role;
select tests.authenticate_as('nw2');
select public.mark_notifications_read();
reset role;
select ok((select count(*) from public.notifications where recipient_profile_id = current_setting('t.w1')::uuid and read_at is not null) > 0,
  'marking read only touches the caller''s own rows');

-- ---------------------------------------------------------------------------
-- Blocks: no announcement, and old notifications disappear
-- ---------------------------------------------------------------------------
select tests.authenticate_as('ncli');
select set_config('t.gig3', pg_temp.gig()::text, true);
select set_config('t.i5', public.create_invitation(current_setting('t.gig3')::uuid, current_setting('t.w3')::uuid)::text, true);
reset role;
select tests.authenticate_as('nw3');
select public.block_profile(current_setting('t.cli')::uuid);
select is((select count(*)::int from public.get_my_notifications() where invitation_id = current_setting('t.i5')::uuid), 0,
  'notifications involving a blocked person disappear');
select is((select count(*)::int from public.notifications where invitation_id = current_setting('t.i5')::uuid), 0,
  'also from a direct read, so the two cannot be compared');
reset role;
select ok(not ('invitation_closed' = any (pg_temp.types(current_setting('t.w3')::uuid))),
  'a closure caused by a block is not announced');
select tests.authenticate_as('ncli');
select is((select count(*)::int from public.get_my_notifications() where invitation_id = current_setting('t.i5')::uuid), 0,
  'for either side');
reset role;

-- Suspended people read nothing.
update public.profiles set status = 'suspended' where id = current_setting('t.w1')::uuid;
select tests.authenticate_as('nw1');
select is((select count(*)::int from public.notifications), 0, 'suspended accounts read no notifications');
select throws_ok($$ select public.count_my_unread_notifications() $$, '42501', 'PROFILE_NOT_ACTIVE',
  'nor counts');
reset role;
select ok(exists (select 1 from pg_publication_tables
  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'),
  'notifications are published for Realtime');

select * from finish();
rollback;
