-- M2: guard tests that protect every later migration.
--
-- These run on every PR. When a later milestone adds a table or a function,
-- these tests fail unless it follows the security rules in
-- docs/SECURITY_AND_PRIVACY.md. Extend the allowlists deliberately, in review.
begin;
select plan(14);

-- 1. Every table in the exposed `public` schema has RLS enabled.
select is_empty(
  $$
    select c.relname::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
  $$,
  'every table in public has row level security enabled'
);

-- 2. Every table in `private` also has RLS enabled (defense in depth).
select is_empty(
  $$
    select c.relname::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'private'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
  $$,
  'every table in private has row level security enabled'
);

-- 3. anon may execute only allowlisted functions (directly or via PUBLIC).
select set_eq(
  $$
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and has_function_privilege('anon', p.oid, 'execute')
  $$,
  array[
    -- M7: public listing search and the GPS neighbourhood lookup (returns
    -- only public neighbourhood names); both return no coordinates.
    'search_public_listings(uuid,uuid,text,listing_price_type,uuid,integer,text,text,integer)',
    'find_nearest_service_area(double precision,double precision)',
    -- M17: public reputation (visible reviews only)
    'get_profile_reviews(uuid,text,integer)',
    'get_rating_summaries(uuid[],text)',
    -- M19: restricted and prohibited categories for the public policy page
    'get_policy_categories()'
  ],
  'anon can execute exactly the allowlisted functions'
);

-- 4. authenticated may execute only allowlisted functions.
select set_eq(
  $$
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and has_function_privilege('authenticated', p.oid, 'execute')
  $$,
  array[
    -- M2: helpers used in RLS policies
    'private.is_moderator()',
    'private.is_admin()',
    -- M3: profiles
    'private.current_profile_id()',
    'complete_onboarding(account_type,text,text,boolean,boolean,boolean)',
    'get_my_profile()',
    -- M3: avatars (only the server writes files; users set their own path)
    'set_my_avatar(text)',
    -- M4: skills
    'search_skills(text,integer)',
    'set_my_skills(uuid[])',
    -- M5: worker settings and location
    'set_my_worker_settings(boolean,boolean,boolean)',
    'set_my_service_area(uuid,integer)',
    'delete_my_location()',
    'find_nearest_service_area(double precision,double precision)',
    -- M6: service listings
    'save_listing(uuid,uuid,text,text,listing_delivery_mode,listing_price_type,bigint,text,uuid[])',
    'set_listing_status(uuid,listing_status)',
    'duplicate_listing(uuid)',
    -- M7: listing search
    'search_public_listings(uuid,uuid,text,listing_price_type,uuid,integer,text,text,integer)',
    -- M8: blocks (block_peer_ids is used by the profiles RLS policy)
    'private.block_peer_ids()',
    'block_profile(uuid)',
    'unblock_profile(uuid)',
    'get_my_blocks()',
    -- M9: gig requests
    'save_gig(uuid,uuid,text,text,text,gig_delivery_mode,gig_budget_type,bigint,bigint,boolean,gig_schedule_type,timestamp with time zone,timestamp with time zone,timestamp with time zone,uuid,integer,text,uuid[])',
    'set_gig_status(uuid,gig_status,text)',
    'delete_gig_draft(uuid)',
    'get_my_gigs(uuid)',
    -- M10: worker unavailability and eligible-worker search
    'add_my_unavailability(date,date)',
    'remove_my_unavailability(uuid)',
    'search_eligible_workers(uuid)',
    -- M11: manual invitations
    'create_invitation(uuid,uuid,text,bigint,uuid)',
    'withdraw_invitation(uuid)',
    'release_invitation(uuid)',
    'respond_invitation(uuid,boolean,invitation_decline_reason)',
    'get_gig_invitations(uuid)',
    'get_my_invitations()',
    'get_invitation(uuid)',
    -- M12: conversations (can_read_conversation is used by the RLS policies)
    'private.can_read_conversation(uuid)',
    'send_message(uuid,text)',
    'mark_conversation_read(uuid)',
    'get_my_conversations(uuid)',
    -- M13: terms and engagements
    'propose_terms(uuid,text,text,agreement_price_type,bigint,integer,timestamp with time zone,text)',
    'confirm_terms(uuid,integer)',
    'get_agreement(uuid)',
    'get_my_engagements(uuid)',
    -- M14: engagement lifecycle
    'transition_engagement(uuid,text,text,text)',
    'resolve_cancelled_gig(uuid,boolean)',
    'get_engagement_timeline(uuid)',
    -- M15: notifications (my_active_profile_id_or_null is used by RLS)
    'private.my_active_profile_id_or_null()',
    'private.can_see_notification(uuid,uuid)',
    'get_my_notifications(integer)',
    'count_my_unread_notifications()',
    'mark_notifications_read(uuid[])',
    -- M16: automatic matching
    'start_match_run(uuid,jsonb)',
    'stop_match_run(uuid)',
    'resume_match_run(uuid)',
    'get_match_run(uuid)',
    -- M17: reviews
    'submit_review(uuid,integer,text)',
    'get_engagement_reviews(uuid)',
    'get_profile_reviews(uuid,text,integer)',
    'get_rating_summaries(uuid[],text)',
    'get_policy_categories()',
    -- M18: reports and staff two-factor
    'am_i_staff()',
    'create_report(report_target_type,uuid,report_category,text)',
    'get_my_reports()',
    -- M18 part B: moderation (staff with two-factor only, checked inside)
    'mod_list_reports(report_status,integer)',
    'mod_get_report(uuid)',
    'mod_update_report(uuid,report_status,text)',
    'mod_add_note(uuid,text)',
    'mod_set_hidden(report_target_type,uuid,boolean,text,report_category,uuid)',
    'mod_set_suspended(uuid,boolean,text,report_category,uuid)',
    'mod_resolve_engagement(uuid,text,text,uuid)',
    'mod_read_conversation(uuid,text)',
    'get_my_moderation_notices()',
    'mark_my_moderation_notices_read()',
    -- M19: Terms and Privacy acceptance
    'get_my_legal_status()',
    'accept_legal_terms(text)'
  ],
  'authenticated can execute exactly the allowlisted functions'
);

-- 5. SECURITY DEFINER functions pin an empty search_path.
select is_empty(
  $$
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.prosecdef
      and not coalesce(p.proconfig @> array['search_path=""'], false)
  $$,
  'every SECURITY DEFINER function sets search_path to empty'
);

-- 6. Views bypass RLS unless they run as the invoker. Prefer invoker views
--    over column-granted tables (as public_profiles does, M3). A view that
--    must run as owner needs review, an explicit column list, and an entry here.
select set_eq(
  $$
    select c.oid::regclass::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private')
      and c.relkind in ('v', 'm')
      and not coalesce(c.reloptions @> array['security_invoker=true'], false)
  $$,
  array[]::text[],
  'every view runs with security_invoker unless allowlisted'
);

-- 7. anon has no table privileges in public/private (allowlist grows only by review).
select set_eq(
  $$
    select distinct c.oid::regclass::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private')
      and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger')
  $$,
  array[
    -- M3: invoker view over the public columns of active profiles
    'public_profiles'
  ],
  'anon has no privileges on any table or view unless allowlisted'
);

-- 8-10. Fail-closed defaults: brand-new objects in public grant nothing to the API roles.
create table public.__default_privilege_probe (id int);
create sequence public.__default_privilege_probe_seq;

select ok(
  not has_sequence_privilege('authenticated', 'public.__default_privilege_probe_seq', 'usage,select,update')
    and not has_sequence_privilege('anon', 'public.__default_privilege_probe_seq', 'usage,select,update'),
  'a new public sequence grants nothing to anon or authenticated by default'
);

select ok(
  not has_table_privilege('anon', 'public.__default_privilege_probe', 'select,insert,update,delete'),
  'a new public table grants nothing to anon by default'
);
select ok(
  not has_table_privilege('authenticated', 'public.__default_privilege_probe', 'select,insert,update,delete'),
  'a new public table grants nothing to authenticated by default'
);

-- 11. Every column privilege of the API roles is pinned (M3 security review).
-- Column grants decide what is public, so any new grant must be added here on
-- purpose. Format: role:schema.table.column:privilege.
select set_eq(
  $$
    select grantee || ':' || table_schema || '.' || table_name || '.'
      || column_name || ':' || privilege_type
    from information_schema.column_privileges
    where grantee in ('anon', 'authenticated')
      and table_schema in ('public', 'private')
  $$,
  array[
    'anon:public.business_details.profile_id:SELECT',
    'anon:public.business_details.verification_state:SELECT',
    'anon:public.profiles.account_type:SELECT',
    'anon:public.profiles.area_label:SELECT',
    'anon:public.profiles.avatar_path:SELECT',
    'anon:public.profiles.bio:SELECT',
    'anon:public.profiles.completed_engagements_count:SELECT',
    'anon:public.profiles.display_name:SELECT',
    'anon:public.profiles.id:SELECT',
    'anon:public.profiles.is_client_enabled:SELECT',
    'anon:public.profiles.is_contact_verified:SELECT',
    'anon:public.profiles.is_worker_enabled:SELECT',
    'anon:public.profiles.member_since:SELECT',
    'anon:public.profiles.status:SELECT',
    'anon:public.public_profiles.account_type:SELECT',
    'anon:public.public_profiles.area_label:SELECT',
    'anon:public.public_profiles.avatar_path:SELECT',
    'anon:public.public_profiles.bio:SELECT',
    'anon:public.public_profiles.business_verification_state:SELECT',
    'anon:public.public_profiles.completed_engagements_count:SELECT',
    'anon:public.public_profiles.display_name:SELECT',
    'anon:public.public_profiles.id:SELECT',
    'anon:public.public_profiles.is_client_enabled:SELECT',
    'anon:public.public_profiles.is_contact_verified:SELECT',
    'anon:public.public_profiles.is_worker_enabled:SELECT',
    'anon:public.public_profiles.member_since:SELECT',
    -- M9: gig requests are owner-only (RLS); locations never expose the point
    'authenticated:public.gig_locations.address_text:SELECT',
    'authenticated:public.gig_locations.gig_id:SELECT',
    'authenticated:public.gig_locations.search_radius_m:SELECT',
    'authenticated:public.gig_locations.service_area_id:SELECT',
    'authenticated:public.gig_locations.updated_at:SELECT',
    'authenticated:public.gig_request_skills.gig_id:SELECT',
    'authenticated:public.gig_request_skills.skill_id:SELECT',
    'authenticated:public.gig_requests.area_label:SELECT',
    'authenticated:public.gig_requests.budget_is_strict:SELECT',
    'authenticated:public.gig_requests.budget_max_idr:SELECT',
    'authenticated:public.gig_requests.budget_min_idr:SELECT',
    'authenticated:public.gig_requests.budget_type:SELECT',
    'authenticated:public.gig_requests.cancel_reason:SELECT',
    'authenticated:public.gig_requests.category_id:SELECT',
    'authenticated:public.gig_requests.client_profile_id:SELECT',
    'authenticated:public.gig_requests.closed_at:SELECT',
    'authenticated:public.gig_requests.created_at:SELECT',
    'authenticated:public.gig_requests.currency:SELECT',
    'authenticated:public.gig_requests.deadline_at:SELECT',
    'authenticated:public.gig_requests.deliverables:SELECT',
    'authenticated:public.gig_requests.delivery_mode:SELECT',
    'authenticated:public.gig_requests.description:SELECT',
    'authenticated:public.gig_requests.ends_at:SELECT',
    'authenticated:public.gig_requests.id:SELECT',
    'authenticated:public.gig_requests.is_hidden:SELECT',
    'authenticated:public.gig_requests.matching_mode:SELECT',
    'authenticated:public.gig_requests.published_at:SELECT',
    'authenticated:public.gig_requests.schedule_type:SELECT',
    'authenticated:public.gig_requests.starts_at:SELECT',
    'authenticated:public.gig_requests.status:SELECT',
    'authenticated:public.gig_requests.title:SELECT',
    'authenticated:public.gig_requests.updated_at:SELECT',
    -- M15: recipients read their own notifications (RLS; Realtime)
    'authenticated:public.notifications.created_at:SELECT',
    'authenticated:public.notifications.engagement_id:SELECT',
    'authenticated:public.notifications.id:SELECT',
    'authenticated:public.notifications.invitation_id:SELECT',
    'authenticated:public.notifications.read_at:SELECT',
    'authenticated:public.notifications.recipient_profile_id:SELECT',
    'authenticated:public.notifications.type:SELECT',
    -- M12: participants read conversations and messages (RLS; Realtime)
    'authenticated:public.conversations.client_profile_id:SELECT',
    'authenticated:public.conversations.created_at:SELECT',
    'authenticated:public.conversations.id:SELECT',
    'authenticated:public.conversations.invitation_id:SELECT',
    'authenticated:public.conversations.last_message_at:SELECT',
    'authenticated:public.conversations.worker_profile_id:SELECT',
    'authenticated:public.messages.body:SELECT',
    'authenticated:public.messages.conversation_id:SELECT',
    'authenticated:public.messages.created_at:SELECT',
    'authenticated:public.messages.id:SELECT',
    'authenticated:public.messages.sender_profile_id:SELECT',
    -- M10: unavailable ranges are owner-only (RLS)
    'authenticated:public.worker_unavailability.created_at:SELECT',
    'authenticated:public.worker_unavailability.ends_on:SELECT',
    'authenticated:public.worker_unavailability.id:SELECT',
    'authenticated:public.worker_unavailability.profile_id:SELECT',
    'authenticated:public.worker_unavailability.starts_on:SELECT',
    -- M8: the blocker reads their own blocks (RLS: blocker only)
    'authenticated:public.blocks.blocked_profile_id:SELECT',
    'authenticated:public.blocks.blocker_profile_id:SELECT',
    'authenticated:public.blocks.created_at:SELECT',
    'authenticated:public.app_config.created_at:SELECT',
    'authenticated:public.app_config.description:SELECT',
    'authenticated:public.app_config.key:SELECT',
    'authenticated:public.app_config.updated_at:SELECT',
    'authenticated:public.app_config.value:SELECT',
    'authenticated:public.business_details.profile_id:SELECT',
    'authenticated:public.business_details.verification_state:SELECT',
    'authenticated:public.profile_private.age_attested_at:SELECT',
    'authenticated:public.profile_private.age_policy_version:SELECT',
    'authenticated:public.profile_private.created_at:SELECT',
    'authenticated:public.profile_private.profile_id:SELECT',
    'authenticated:public.profile_private.terms_accepted_at:SELECT',
    'authenticated:public.profile_private.terms_accepted_version:SELECT',
    'authenticated:public.profile_private.updated_at:SELECT',
    'authenticated:public.profiles.account_type:SELECT',
    'authenticated:public.profiles.area_label:SELECT',
    'authenticated:public.profiles.avatar_path:SELECT',
    'authenticated:public.profiles.bio:SELECT',
    'authenticated:public.profiles.bio:UPDATE',
    'authenticated:public.profiles.completed_engagements_count:SELECT',
    'authenticated:public.profiles.display_name:SELECT',
    'authenticated:public.profiles.display_name:UPDATE',
    'authenticated:public.profiles.id:SELECT',
    'authenticated:public.profiles.is_client_enabled:SELECT',
    'authenticated:public.profiles.is_client_enabled:UPDATE',
    'authenticated:public.profiles.is_contact_verified:SELECT',
    'authenticated:public.profiles.is_worker_enabled:SELECT',
    'authenticated:public.profiles.is_worker_enabled:UPDATE',
    'authenticated:public.profiles.member_since:SELECT',
    'authenticated:public.profiles.status:SELECT',
    'authenticated:public.profiles.timezone:UPDATE',
    'authenticated:public.public_profiles.account_type:SELECT',
    'authenticated:public.public_profiles.area_label:SELECT',
    'authenticated:public.public_profiles.avatar_path:SELECT',
    'authenticated:public.public_profiles.bio:SELECT',
    'authenticated:public.public_profiles.business_verification_state:SELECT',
    'authenticated:public.public_profiles.completed_engagements_count:SELECT',
    'authenticated:public.public_profiles.display_name:SELECT',
    'authenticated:public.public_profiles.id:SELECT',
    'authenticated:public.public_profiles.is_client_enabled:SELECT',
    'authenticated:public.public_profiles.is_contact_verified:SELECT',
    'authenticated:public.public_profiles.is_worker_enabled:SELECT',
    'authenticated:public.public_profiles.member_since:SELECT',
    'authenticated:public.staff_roles.granted_at:SELECT',
    'authenticated:public.staff_roles.granted_by:SELECT',
    'authenticated:public.staff_roles.role:SELECT',
    'authenticated:public.staff_roles.user_id:SELECT',
    -- M4: public taxonomy (usable rows only, via RLS) and workers' skills
    'anon:public.categories.id:SELECT',
    'anon:public.categories.slug:SELECT',
    'anon:public.categories.name_id:SELECT',
    'anon:public.categories.name_en:SELECT',
    'anon:public.categories.sort_order:SELECT',
    'anon:public.skills.id:SELECT',
    'anon:public.skills.category_id:SELECT',
    'anon:public.skills.slug:SELECT',
    'anon:public.skills.name_id:SELECT',
    'anon:public.skills.name_en:SELECT',
    'anon:public.skills.sort_order:SELECT',
    'anon:public.skill_aliases.id:SELECT',
    'anon:public.skill_aliases.skill_id:SELECT',
    'anon:public.skill_aliases.alias:SELECT',
    'anon:public.profile_skills.profile_id:SELECT',
    'anon:public.profile_skills.skill_id:SELECT',
    'authenticated:public.categories.id:SELECT',
    'authenticated:public.categories.slug:SELECT',
    'authenticated:public.categories.name_id:SELECT',
    'authenticated:public.categories.name_en:SELECT',
    'authenticated:public.categories.sort_order:SELECT',
    'authenticated:public.skills.id:SELECT',
    'authenticated:public.skills.category_id:SELECT',
    'authenticated:public.skills.slug:SELECT',
    'authenticated:public.skills.name_id:SELECT',
    'authenticated:public.skills.name_en:SELECT',
    'authenticated:public.skills.sort_order:SELECT',
    'authenticated:public.skill_aliases.id:SELECT',
    'authenticated:public.skill_aliases.skill_id:SELECT',
    'authenticated:public.skill_aliases.alias:SELECT',
    'authenticated:public.profile_skills.profile_id:SELECT',
    'authenticated:public.profile_skills.skill_id:SELECT',
    -- M5: area names (no coordinates), worker settings, own location (no point)
    'anon:public.service_areas.id:SELECT',
    'anon:public.service_areas.slug:SELECT',
    'anon:public.service_areas.city:SELECT',
    'anon:public.service_areas.district:SELECT',
    'anon:public.service_areas.name:SELECT',
    'anon:public.service_areas.sort_order:SELECT',
    'anon:public.worker_settings.profile_id:SELECT',
    'anon:public.worker_settings.is_available:SELECT',
    'anon:public.worker_settings.accepts_physical:SELECT',
    'anon:public.worker_settings.accepts_remote:SELECT',
    'authenticated:public.service_areas.id:SELECT',
    'authenticated:public.service_areas.slug:SELECT',
    'authenticated:public.service_areas.city:SELECT',
    'authenticated:public.service_areas.district:SELECT',
    'authenticated:public.service_areas.name:SELECT',
    'authenticated:public.service_areas.sort_order:SELECT',
    'authenticated:public.worker_settings.profile_id:SELECT',
    'authenticated:public.worker_settings.is_available:SELECT',
    'authenticated:public.worker_settings.accepts_physical:SELECT',
    'authenticated:public.worker_settings.accepts_remote:SELECT',
    'authenticated:public.worker_locations.profile_id:SELECT',
    'authenticated:public.worker_locations.service_area_id:SELECT',
    'authenticated:public.worker_locations.travel_radius_m:SELECT',
    -- M6: listings (rows filtered by RLS: public = active, not hidden)
    'anon:public.service_listings.id:SELECT',
    'anon:public.service_listings.owner_profile_id:SELECT',
    'anon:public.service_listings.category_id:SELECT',
    'anon:public.service_listings.title:SELECT',
    'anon:public.service_listings.description:SELECT',
    'anon:public.service_listings.delivery_mode:SELECT',
    'anon:public.service_listings.price_type:SELECT',
    'anon:public.service_listings.price_idr:SELECT',
    'anon:public.service_listings.currency:SELECT',
    'anon:public.service_listings.lead_time_text:SELECT',
    'anon:public.service_listings.status:SELECT',
    'anon:public.service_listings.published_at:SELECT',
    'anon:public.service_listings.updated_at:SELECT',
    'anon:public.service_listing_skills.listing_id:SELECT',
    'anon:public.service_listing_skills.skill_id:SELECT',
    'authenticated:public.service_listings.id:SELECT',
    'authenticated:public.service_listings.owner_profile_id:SELECT',
    'authenticated:public.service_listings.category_id:SELECT',
    'authenticated:public.service_listings.title:SELECT',
    'authenticated:public.service_listings.description:SELECT',
    'authenticated:public.service_listings.delivery_mode:SELECT',
    'authenticated:public.service_listings.price_type:SELECT',
    'authenticated:public.service_listings.price_idr:SELECT',
    'authenticated:public.service_listings.currency:SELECT',
    'authenticated:public.service_listings.lead_time_text:SELECT',
    'authenticated:public.service_listings.status:SELECT',
    'authenticated:public.service_listings.pause_reason:SELECT',
    'authenticated:public.service_listings.is_hidden:SELECT',
    'authenticated:public.service_listings.published_at:SELECT',
    'authenticated:public.service_listings.archived_at:SELECT',
    'authenticated:public.service_listings.updated_at:SELECT',
    'authenticated:public.service_listing_skills.listing_id:SELECT',
    'authenticated:public.service_listing_skills.skill_id:SELECT'
  ],
  'anon/authenticated column privileges match the reviewed allowlist'
);

-- 12. No table-wide DELETE, TRUNCATE or TRIGGER for the API roles: deletes go
-- through RPCs (column privileges above cover SELECT/INSERT/UPDATE/REFERENCES).
select is_empty(
  $$
    select r.rolname || ':' || c.oid::regclass::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join (values ('anon'), ('authenticated')) as r (rolname)
    where n.nspname in ('public', 'private')
      and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and has_table_privilege(r.rolname, c.oid, 'delete,truncate,trigger')
  $$,
  'anon/authenticated have no DELETE, TRUNCATE or TRIGGER on any table'
);

-- 13. No coordinate column (PostGIS geography/geometry) is readable by an API
-- role, in any table or view (MAT-09, SECURITY_AND_PRIVACY §6).
select is_empty(
  $$
    select cp.grantee || ':' || cp.table_schema || '.' || cp.table_name || '.' || cp.column_name
    from information_schema.column_privileges cp
    join information_schema.columns c
      on c.table_schema = cp.table_schema and c.table_name = cp.table_name
     and c.column_name = cp.column_name
    where cp.grantee in ('anon', 'authenticated', 'PUBLIC')
      and cp.table_schema in ('public', 'private')
      and c.udt_name in ('geography', 'geometry')
  $$,
  'no API role can read any coordinate column'
);

-- 14. No function callable by an API role returns coordinates (as a value or
-- a table column).
select is_empty(
  $$
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and (has_function_privilege('anon', p.oid, 'execute')
           or has_function_privilege('authenticated', p.oid, 'execute'))
      and exists (
        select 1
        from unnest(array[p.prorettype] || coalesce(p.proallargtypes, array[]::oid[])) as t (oid)
        join pg_type ty on ty.oid = t.oid
        where ty.typname in ('geography', 'geometry', '_geography', '_geometry')
      )
  $$,
  'no API-callable function returns or accepts coordinate types'
);

select * from finish();
rollback;
