-- M2: product configuration holds the approved defaults and is read-only to clients.
begin;
select plan(8);

select tests.create_user('alice');

select tests.authenticate_as('alice');
select results_eq(
  $$ select key, value from public.app_config order by key $$,
  $$ values
       ('auth_email_per_email_hour', '5'::jsonb),
       ('auth_email_per_ip_hour', '20'::jsonb),
       ('auth_sign_in_per_email_15m', '10'::jsonb),
       ('auth_sign_in_per_ip_15m', '50'::jsonb),
       ('auth_sign_up_per_ip_hour', '20'::jsonb),
       ('auto_invites_per_worker_per_day', '3'::jsonb),
       ('auto_match_max_attempts', '5'::jsonb),
       ('auto_match_max_candidates', '50'::jsonb),
       ('block_max_per_profile', '500'::jsonb),
       ('block_writes_per_hour', '30'::jsonb),
       ('engagement_writes_per_hour', '60'::jsonb),
       ('freeze_reports_per_day', '3'::jsonb),
       ('gig_budget_max_idr', '100000000'::jsonb),
       ('gig_budget_min_idr', '1000'::jsonb),
       ('gig_max_drafts_per_client', '20'::jsonb),
       ('gig_max_open_per_client', '10'::jsonb),
       ('gig_max_schedule_days', '365'::jsonb),
       ('gig_writes_per_hour', '60'::jsonb),
       ('invitation_cooldown_hours', '24'::jsonb),
       ('invitation_expiry_minutes', '120'::jsonb),
       ('invitation_ineligible_per_hour', '10'::jsonb),
       ('invitation_responses_per_hour', '60'::jsonb),
       ('invitation_writes_per_hour', '20'::jsonb),
       ('legal_version', '"2026-12-20-draft"'::jsonb),
       ('listing_max_per_worker', '20'::jsonb),
       ('listing_price_max_idr', '100000000'::jsonb),
       ('listing_price_min_idr', '1000'::jsonb),
       ('listing_writes_per_hour', '60'::jsonb),
       ('manual_invitation_expiry_hours', '24'::jsonb),
       ('manual_max_active_invitations', '3'::jsonb),
       ('match_max_candidates', '200'::jsonb),
       ('match_searches_per_hour', '60'::jsonb),
       ('messages_per_10_minutes', '60'::jsonb),
       ('reports_per_day', '10'::jsonb),
       ('review_min_count', '3'::jsonb),
       ('review_reveal_days', '14'::jsonb),
       ('review_window_days', '14'::jsonb),
       ('review_writes_per_hour', '30'::jsonb),
       ('scoring_version', '"v1.1"'::jsonb),
       ('terms_confirmation_timeout_hours', '24'::jsonb),
       ('terms_max_estimated_hours', '1000'::jsonb),
       ('terms_max_versions', '20'::jsonb),
       ('terms_writes_per_hour', '30'::jsonb),
       ('unavailability_max_days_ahead', '365'::jsonb),
       ('unavailability_max_per_worker', '20'::jsonb),
       ('unavailability_writes_per_hour', '30'::jsonb),
       ('undated_gig_expiry_days', '30'::jsonb)
  $$,
  'signed-in users read exactly the approved configuration defaults'
);
select throws_ok(
  $$ insert into public.app_config (key, value, description) values ('x', '1', 'x') $$,
  '42501', null,
  'signed-in users cannot add configuration'
);
select throws_ok(
  $$ update public.app_config set value = '1' where key = 'invitation_expiry_minutes' $$,
  '42501', null,
  'signed-in users cannot change configuration'
);
select throws_ok(
  $$ delete from public.app_config $$,
  '42501', null,
  'signed-in users cannot delete configuration'
);
reset role;

select tests.authenticate_as_anon();
select throws_ok(
  $$ select * from public.app_config $$,
  '42501', null,
  'signed-out visitors cannot read configuration'
);
reset role;

-- Constraints and the shared updated_at trigger
select throws_ok(
  $$ insert into public.app_config (key, value, description) values ('Bad Key', '1', 'x') $$,
  '23514', null,
  'configuration keys must be snake_case'
);

update public.app_config
set value = '90', updated_at = '2000-01-01'
where key = 'invitation_expiry_minutes';

select ok(
  (select updated_at > '2000-01-02' from public.app_config where key = 'invitation_expiry_minutes'),
  'the updated_at trigger overrides any value the writer supplies'
);
select is(
  (select updated_at from public.app_config where key = 'invitation_expiry_minutes'),
  now(),
  'updated_at is set to the transaction time'
);

select * from finish();
rollback;
