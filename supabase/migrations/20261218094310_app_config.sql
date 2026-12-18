-- M2: product configuration (docs/DATA_MODEL.md §3.6).
--
-- Values approved by the product owner on 2026-12-18 (docs/DECISIONS.md B.1).
-- Never store secrets here: every signed-in user can read this table.
-- Changes go through migrations until the audited admin tools in M18.

create table public.app_config (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  value jsonb not null,
  description text not null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.app_config is
  'Non-secret product configuration. Readable by signed-in users; no client writes.';

alter table public.app_config enable row level security;

grant select on public.app_config to authenticated;

create policy app_config_select_authenticated
  on public.app_config
  for select
  to authenticated
  using (true);

create trigger set_updated_at
  before update on public.app_config
  for each row execute function private.set_updated_at();

insert into public.app_config (key, value, description) values
  ('invitation_expiry_minutes', '120',
   'Minutes before a pending invitation expires (PRD-7).'),
  ('auto_match_max_attempts', '5',
   'Maximum invitations per automatic match run (PRD-7).'),
  ('manual_max_active_invitations', '3',
   'Maximum pending or accepted invitations per gig in manual mode (OQ-3).'),
  ('terms_confirmation_timeout_hours', '24',
   'Hours after acceptance before unconfirmed terms are abandoned (OQ-6).'),
  ('undated_gig_expiry_days', '30',
   'Days after publishing before a gig without a date or deadline expires (OQ-12).'),
  ('review_reveal_days', '14',
   'Days after completion before reviews are revealed if only one party has submitted (OQ-10).'),
  ('scoring_version', '"v1"',
   'Matching scoring model version used for new match runs (ADR-4).');
