-- M16 (GIG-06, GIG-07, PRD §5.5, §7.4): automatic matching and due work.
--
-- Approved earlier: OQ-4 one mode at a time per gig; OQ-5 stopping withdraws
-- the pending invitation; OQ-6 terms abandoned after 24 h pause the run (the
-- client resumes or stops); PRD-7 invitations of a run expire after 2 hours,
-- at most 5 attempts; both read from app_config and snapshotted per run.
--
-- Recommended overnight by engineering, pending product-owner confirmation
-- (DECISIONS M16-AUTO):
-- * Due work runs inside the database: pg_cron calls
--   private.process_due_work() every minute (expire invitations, abandon
--   terms past the deadline, expire gigs). Everything it does is SQL, so no
--   web route or secret is needed and it works on any host. Lazy checks stay
--   in place, so correctness never depends on the schedule (ADR-5).
-- * The client starts a run from an open gig with no manual invitations. The
--   app ranks the eligible workers (scoring v1, TypeScript) and the database
--   stores that ranked snapshot; every invitation re-checks eligibility.
-- * The client is notified when an invitation expires.
--
-- Automatic matching selects and invites; it never assigns. The worker must
-- accept and both must confirm terms (CLAUDE.md core constraint).
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE / CLIENT_NOT_ENABLED,
--   QJ409 GIG_NOT_OPEN / INVITATIONS_ACTIVE / AUTO_MATCH_ACTIVE / INVALID_TRANSITION,
--   QJ429 RATE_LIMITED, P0002 GIG_NOT_FOUND / RUN_NOT_FOUND,
--   22023 INVALID_CANDIDATES

create extension if not exists pg_cron;

alter type public.notification_type add value if not exists 'invitation_expired';

create type public.match_run_status as enum (
  'running', 'awaiting_terms', 'paused', 'succeeded', 'exhausted', 'stopped', 'cancelled'
);
create type public.match_candidate_outcome as enum (
  'not_invited', 'invited', 'skipped_ineligible', 'declined', 'expired', 'accepted',
  'withdrawn', 'closed', 'abandoned', 'converted'
);

insert into public.app_config (key, value, description) values
  ('auto_match_max_candidates', '50',
   'Most ranked candidates stored for one automatic run (M16).'),
  ('auto_invites_per_worker_per_day', '3',
   'Most automatic invitations one worker receives from the same client per day (M16 security review: start/stop spam).');

-- Adds n to a rate-limit window without raising, and says whether the total
-- is still within the limit. Unlike check_rate_limit, the count is kept even
-- when the caller then refuses: nothing is raised, so nothing rolls back
-- (security review: probing must cost something).
create function private.consume_rate_limit(
  p_bucket text, p_subject text, p_n integer, p_limit integer, p_window interval
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seconds bigint := extract(epoch from p_window)::bigint;
  v_start timestamptz;
  v_count integer;
begin
  if p_n <= 0 then
    return true;
  end if;
  v_start := to_timestamp((floor(extract(epoch from now()))::bigint / v_seconds) * v_seconds);
  insert into private.rate_limits as rl (bucket, subject, window_start, count)
  values (p_bucket, p_subject, v_start, p_n)
  on conflict (bucket, subject, window_start) do update set count = rl.count + p_n
  returning rl.count into v_count;
  return v_count <= p_limit;
end;
$$;

revoke all on function private.consume_rate_limit(text, text, integer, integer, interval) from public, anon, authenticated;

-- 'auto' is now allowed while a run is active.
alter table public.gig_requests drop constraint gig_requests_matching_mode_check;

create table public.match_runs (
  id uuid primary key default gen_random_uuid(),
  gig_id uuid not null references public.gig_requests (id) on delete cascade,
  client_profile_id uuid not null references public.profiles (id) on delete cascade,
  status public.match_run_status not null default 'running',
  scoring_version text not null,
  -- Snapshotted from app_config at the start (PRD §5.5).
  invitation_expiry_minutes integer not null check (invitation_expiry_minutes > 0),
  max_attempts integer not null check (max_attempts > 0),
  attempts integer not null default 0 check (attempts >= 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  check ((status in ('succeeded', 'exhausted', 'stopped', 'cancelled')) = (ended_at is not null))
);

-- OQ-4: one active run per gig.
create unique index match_runs_one_active_per_gig
  on public.match_runs (gig_id) where status in ('running', 'awaiting_terms', 'paused');
create index match_runs_client_idx on public.match_runs (client_profile_id);

create table public.match_candidates (
  run_id uuid not null references public.match_runs (id) on delete cascade,
  worker_profile_id uuid not null references public.profiles (id) on delete cascade,
  rank integer not null check (rank >= 1),
  -- Scoring v1 total and components in basis points (auditability, PRD §12.1).
  score integer not null check (score between 0 and 10000),
  components jsonb not null default '{}',
  outcome public.match_candidate_outcome not null default 'not_invited',
  invitation_id uuid references public.invitations (id) on delete set null,
  primary key (run_id, worker_profile_id),
  unique (run_id, rank)
);

create trigger set_updated_at
  before update on public.match_runs
  for each row execute function private.set_updated_at();

alter table public.match_runs enable row level security;
alter table public.match_candidates enable row level security;
-- No API grants: the client reads its run through get_match_run().

alter table public.invitations
  add column match_run_id uuid references public.match_runs (id) on delete set null;
-- PRD §7.4: at most one pending invitation per run.
create unique index invitations_one_pending_per_run
  on public.invitations (match_run_id) where status = 'pending' and match_run_id is not null;

-- ---------------------------------------------------------------------------
-- Advancing a run: invite the next still-eligible candidate, or end it.
-- ---------------------------------------------------------------------------
create function private.advance_match_run(p_run_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.match_runs;
  v_gig public.gig_requests;
  v_cand public.match_candidates;
  v_inv uuid;
begin
  select r.* into v_run from public.match_runs r where r.id = p_run_id for update;
  if v_run.id is null or v_run.status <> 'running' then
    return;
  end if;
  select g.* into v_gig from public.gig_requests g where g.id = v_run.gig_id;
  -- A run ends with its client's account (security review).
  if not exists (select 1 from public.profiles p
                 where p.id = v_run.client_profile_id and p.status = 'active' and p.is_client_enabled)
     or v_gig.status <> 'open' or v_gig.is_hidden or private.gig_is_expired(v_gig) then
    update public.match_runs set status = 'cancelled', ended_at = now() where id = v_run.id;
    update public.gig_requests set matching_mode = 'manual' where id = v_gig.id;
    return;
  end if;
  -- A pending invitation of this run is still out: nothing to do.
  if exists (select 1 from public.invitations i
             where i.match_run_id = v_run.id and i.status = 'pending' and i.expires_at > now()) then
    return;
  end if;

  loop
    if v_run.attempts >= v_run.max_attempts then
      exit;
    end if;
    select c.* into v_cand from public.match_candidates c
    where c.run_id = v_run.id and c.outcome = 'not_invited'
    order by c.rank limit 1
    for update;
    exit when v_cand.run_id is null;

    -- Re-check every hard filter for this one candidate (PRD §7.4), and
    -- that they have no other active invitation for this gig.
    -- ...and the same anti-spam rules as manual invitations: the re-invite
    -- cooldown (decline, withdrawal, cancelled engagement on this gig) and a
    -- daily cap per worker from this client (security review).
    if not exists (select 1 from private.eligible_workers(v_gig, v_run.client_profile_id, v_cand.worker_profile_id))
       or exists (select 1 from public.invitations i
                  where i.gig_id = v_gig.id and i.worker_profile_id = v_cand.worker_profile_id
                    and (i.status in ('pending', 'accepted')
                         or (i.status in ('declined', 'withdrawn')
                             and i.updated_at > now() - make_interval(hours => private.config_int('invitation_cooldown_hours')::integer))))
       or exists (select 1 from public.engagements e
                  where e.gig_id = v_gig.id and e.worker_profile_id = v_cand.worker_profile_id
                    and e.status = 'cancelled'
                    and e.cancelled_at > now() - make_interval(hours => private.config_int('invitation_cooldown_hours')::integer))
       or (select count(*) from public.invitations i
           where i.client_profile_id = v_run.client_profile_id and i.worker_profile_id = v_cand.worker_profile_id
             and i.match_run_id is not null and i.created_at > now() - interval '1 day')
          >= private.config_int('auto_invites_per_worker_per_day') then
      update public.match_candidates set outcome = 'skipped_ineligible'
      where run_id = v_cand.run_id and worker_profile_id = v_cand.worker_profile_id;
      v_cand := null;
      continue;
    end if;

    perform set_config('qerjaan.invitation_actor', '', true);
    insert into public.invitations (gig_id, client_profile_id, worker_profile_id, match_run_id, expires_at)
    values (v_gig.id, v_run.client_profile_id, v_cand.worker_profile_id, v_run.id,
            now() + make_interval(mins => v_run.invitation_expiry_minutes))
    returning id into v_inv;
    update public.match_candidates set outcome = 'invited', invitation_id = v_inv
    where run_id = v_cand.run_id and worker_profile_id = v_cand.worker_profile_id;
    update public.match_runs set attempts = attempts + 1 where id = v_run.id;
    return;
  end loop;

  update public.match_runs set status = 'exhausted', ended_at = now() where id = v_run.id;
  update public.gig_requests set matching_mode = 'manual' where id = v_gig.id;
end;
$$;

revoke all on function private.advance_match_run(uuid) from public, anon, authenticated;

-- Invitation outcomes drive the run.
create function private.match_run_on_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_outcome public.match_candidate_outcome;
begin
  if new.match_run_id is null or new.status is not distinct from old.status then
    return new;
  end if;
  v_outcome := case new.status
    when 'accepted' then 'accepted' when 'declined' then 'declined'
    when 'expired' then 'expired' when 'withdrawn' then 'withdrawn'
    when 'closed' then 'closed' when 'abandoned' then 'abandoned'
    when 'converted' then 'converted' end::public.match_candidate_outcome;
  if v_outcome is not null then
    update public.match_candidates set outcome = v_outcome
    where run_id = new.match_run_id and invitation_id = new.id;
  end if;

  if new.status = 'accepted' then
    update public.match_runs set status = 'awaiting_terms'
    where id = new.match_run_id and status = 'running';
  elsif new.status = 'converted' then
    update public.match_runs set status = 'succeeded', ended_at = now()
    where id = new.match_run_id and status in ('running', 'awaiting_terms');
    update public.gig_requests set matching_mode = 'manual' where id = new.gig_id;
  elsif new.status = 'abandoned' then
    -- OQ-6: the client chooses whether to continue.
    update public.match_runs set status = 'paused'
    where id = new.match_run_id and status = 'awaiting_terms';
  elsif new.status in ('declined', 'expired', 'closed', 'withdrawn') then
    -- A failure to invite the next candidate must not undo the worker's own
    -- action (or a due-work batch): the run pauses instead (security review).
    begin
      perform private.advance_match_run(new.match_run_id);
    exception when others then
      update public.match_runs set status = 'paused'
      where id = new.match_run_id and status = 'running';
    end;
  end if;
  return new;
end;
$$;

revoke all on function private.match_run_on_invitation() from public, anon, authenticated;

create trigger match_run_on_invitation
  after update of status on public.invitations
  for each row execute function private.match_run_on_invitation();

-- A gig that stops being open ends its active run.
create function private.match_run_on_gig()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'open' and new.status <> 'open' then
    update public.match_runs set
      status = case when new.status = 'filled' then 'succeeded'::public.match_run_status
                    else 'cancelled'::public.match_run_status end,
      ended_at = now()
    where gig_id = new.id and status in ('running', 'awaiting_terms', 'paused');
    update public.gig_requests set matching_mode = 'manual' where id = new.id and matching_mode <> 'manual';
  end if;
  return new;
end;
$$;

revoke all on function private.match_run_on_gig() from public, anon, authenticated;

create trigger match_run_on_gig
  after update of status on public.gig_requests
  for each row execute function private.match_run_on_gig();

-- The client hears when an invitation expires (now that expiry is written).
create or replace function private.notify_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.worker_profile_id, 'invitation_received', new.id, null);
  elsif new.status is distinct from old.status then
    case new.status
      when 'accepted' then perform private.notify(new.client_profile_id, 'invitation_accepted', new.id, null);
      when 'declined' then perform private.notify(new.client_profile_id, 'invitation_declined', new.id, null);
      when 'expired' then perform private.notify(new.client_profile_id, 'invitation_expired', new.id, null);
      when 'withdrawn' then
        -- An invitation withdrawn before the worker saw it just disappears.
        delete from public.notifications n
        where n.invitation_id = new.id and n.type = 'invitation_received' and n.read_at is null;
        if not found then
          perform private.notify(new.worker_profile_id, 'invitation_withdrawn', new.id, null);
        end if;
      when 'closed' then
        if new.closed_reason is distinct from 'blocked' then
          perform private.notify(new.worker_profile_id, 'invitation_closed', new.id, null);
        end if;
      else null;
    end case;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Client RPCs
-- ---------------------------------------------------------------------------

-- Starts an automatic run with the app's ranked snapshot:
-- [{"worker_profile_id": uuid, "score": int, "components": {...}}, ...] best first.
create function public.start_match_run(p_gig_id uuid, p_candidates jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_client_profile();
  v_gig public.gig_requests;
  v_run uuid;
  v_count integer;
  v_ids uuid[];
  v_dropped integer;
begin
  perform private.check_rate_limit(
    'match_search', v_profile.id::text,
    private.config_int('match_searches_per_hour')::integer, interval '1 hour'
  );
  -- A run sends invitations: it also counts as an invitation write.
  perform private.check_rate_limit(
    'invitation_write', v_profile.id::text,
    private.config_int('invitation_writes_per_hour')::integer, interval '1 hour'
  );
  select g.* into v_gig from public.gig_requests g
  where g.id = p_gig_id and g.client_profile_id = v_profile.id
  for update;
  if v_gig.id is null then
    raise exception 'GIG_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_gig.status <> 'open' or v_gig.is_hidden or private.gig_is_expired(v_gig) then
    raise exception 'GIG_NOT_OPEN' using errcode = 'QJ409';
  end if;
  perform private.expire_stale_invitations(v_gig.id);
  -- OQ-4: one mode at a time.
  if private.gig_has_active_invitations(v_gig.id) then
    raise exception 'INVITATIONS_ACTIVE' using errcode = 'QJ409';
  end if;
  if exists (select 1 from public.match_runs r
             where r.gig_id = v_gig.id and r.status in ('running', 'awaiting_terms', 'paused')) then
    raise exception 'AUTO_MATCH_ACTIVE' using errcode = 'QJ409';
  end if;

  if p_candidates is null or jsonb_typeof(p_candidates) <> 'array' then
    raise exception 'INVALID_CANDIDATES' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_candidates);
  if v_count = 0 or v_count > private.config_int('auto_match_max_candidates') then
    raise exception 'INVALID_CANDIDATES' using errcode = '22023';
  end if;
  begin
    select array_agg((c.value ->> 'worker_profile_id')::uuid order by c.ordinality)
    into v_ids
    from jsonb_array_elements(p_candidates) with ordinality as c(value, ordinality)
    where jsonb_typeof(c.value) = 'object'
      and (c.value ->> 'score')::integer between 0 and 10000
      and jsonb_typeof(coalesce(c.value -> 'components', '{}'::jsonb)) = 'object'
      and length(coalesce(c.value -> 'components', '{}'::jsonb)::text) <= 2000;
  exception when others then
    raise exception 'INVALID_CANDIDATES' using errcode = '22023';
  end;
  if coalesce(cardinality(v_ids), 0) <> v_count or cardinality(array(select distinct unnest(v_ids))) <> v_count then
    raise exception 'INVALID_CANDIDATES' using errcode = '22023';
  end if;

  -- Only ids the hard filters accept now are kept. Each dropped id costs one
  -- ineligible attempt (committed, not rolled back), the same price as a
  -- refused manual invitation, so the snapshot is no free eligibility probe.
  select count(*) into v_dropped from unnest(v_ids) as x(id)
  where not exists (select 1 from private.eligible_workers(v_gig, v_profile.id) e where e.worker_profile_id = x.id);
  if not private.consume_rate_limit('invitation_ineligible', v_profile.id::text, v_dropped,
                                    private.config_int('invitation_ineligible_per_hour')::integer, interval '1 hour') then
    return null;
  end if;
  if v_dropped = v_count then
    return null;
  end if;

  insert into public.match_runs (gig_id, client_profile_id, scoring_version, invitation_expiry_minutes, max_attempts)
  values (v_gig.id, v_profile.id,
          (select a.value #>> '{}' from public.app_config a where a.key = 'scoring_version'),
          private.config_int('invitation_expiry_minutes')::integer,
          private.config_int('auto_match_max_attempts')::integer)
  returning id into v_run;

  begin
    insert into public.match_candidates (run_id, worker_profile_id, rank, score, components)
    select v_run, k.id, row_number() over (order by k.ordinality)::integer, k.score, k.components
    from (
      select (c.value ->> 'worker_profile_id')::uuid as id, c.ordinality,
             (c.value ->> 'score')::integer as score, coalesce(c.value -> 'components', '{}'::jsonb) as components
      from jsonb_array_elements(p_candidates) with ordinality as c(value, ordinality)
    ) k
    where exists (select 1 from private.eligible_workers(v_gig, v_profile.id) e where e.worker_profile_id = k.id);
  exception when others then
    -- Malformed ids or scores, duplicates or unknown profiles.
    raise exception 'INVALID_CANDIDATES' using errcode = '22023';
  end;
  -- Every invitation still re-checks eligibility and the anti-spam rules.

  update public.gig_requests set matching_mode = 'auto' where id = v_gig.id;
  perform private.advance_match_run(v_run);
  return v_run;
end;
$$;

revoke all on function public.start_match_run(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.start_match_run(uuid, jsonb) to authenticated;

-- OQ-5: stopping withdraws the pending invitation of the run.
create function public.stop_match_run(p_gig_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_client_profile();
  v_run public.match_runs;
begin
  perform private.check_gig_write_rate(v_profile.id);
  -- Gig first, then run, then invitations: the repo's lock order.
  perform 1 from public.gig_requests g
  where g.id = p_gig_id and g.client_profile_id = v_profile.id for update;
  select r.* into v_run from public.match_runs r
  where r.gig_id = p_gig_id and r.client_profile_id = v_profile.id
    and r.status in ('running', 'awaiting_terms', 'paused')
  for update;
  if v_run.id is null then
    raise exception 'RUN_NOT_FOUND' using errcode = 'P0002';
  end if;
  update public.match_runs set status = 'stopped', ended_at = now() where id = v_run.id;
  perform set_config('qerjaan.invitation_actor', v_profile.id::text, true);
  update public.invitations set status = 'withdrawn'
  where match_run_id = v_run.id and status = 'pending';
  update public.gig_requests set matching_mode = 'manual' where id = p_gig_id;
end;
$$;

revoke all on function public.stop_match_run(uuid) from public, anon, authenticated;
grant execute on function public.stop_match_run(uuid) to authenticated;

-- OQ-6: resume a paused run with the next candidate.
create function public.resume_match_run(p_gig_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_client_profile();
  v_run public.match_runs;
begin
  perform private.check_gig_write_rate(v_profile.id);
  perform 1 from public.gig_requests g
  where g.id = p_gig_id and g.client_profile_id = v_profile.id for update;
  -- Lazily abandoned terms pause the run before it can be resumed.
  perform private.expire_stale_invitations(p_gig_id);
  select r.* into v_run from public.match_runs r
  where r.gig_id = p_gig_id and r.client_profile_id = v_profile.id and r.status = 'paused'
  for update;
  if v_run.id is null then
    raise exception 'RUN_NOT_FOUND' using errcode = 'P0002';
  end if;
  update public.match_runs set status = 'running' where id = v_run.id;
  perform private.advance_match_run(v_run.id);
end;
$$;

revoke all on function public.resume_match_run(uuid) from public, anon, authenticated;
grant execute on function public.resume_match_run(uuid) to authenticated;

-- The gig's latest run, for its owner: status, attempts and the candidate
-- currently invited (name only).
create function public.get_match_run(p_gig_id uuid)
returns table (
  id uuid,
  status public.match_run_status,
  attempts integer,
  max_attempts integer,
  candidates integer,
  current_worker_name text,
  current_status public.invitation_status,
  current_expires_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := private.my_active_profile_id();
begin
  return query
  select r.id, r.status, r.attempts, r.max_attempts,
         (select count(*)::integer from public.match_candidates c where c.run_id = r.id),
         case when p.status = 'active' and not private.is_blocked(v_profile_id, p.id) then p.display_name end,
         private.invitation_effective_status(i), i.expires_at, r.created_at
  from public.match_runs r
  left join lateral (
    select i2.* from public.invitations i2 where i2.match_run_id = r.id
    order by i2.created_at desc limit 1
  ) i on true
  left join public.profiles p on p.id = i.worker_profile_id
  where r.gig_id = p_gig_id and r.client_profile_id = v_profile_id
  order by r.created_at desc
  limit 1;
end;
$$;

revoke all on function public.get_match_run(uuid) from public, anon, authenticated;
grant execute on function public.get_match_run(uuid) to authenticated;

-- OQ-4: manual invitations are refused while an automatic run is active.
create or replace function public.create_invitation(
  p_gig_id uuid,
  p_worker_profile_id uuid,
  p_note text default null,
  p_proposed_price_idr bigint default null,
  p_listing_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_client_profile();
  v_gig public.gig_requests;
  v_note text := nullif(btrim(p_note), '');
  v_id uuid;
begin
  perform private.check_rate_limit(
    'invitation_write', v_profile.id::text,
    private.config_int('invitation_writes_per_hour')::integer, interval '1 hour'
  );

  select g.* into v_gig from public.gig_requests g
  where g.id = p_gig_id and g.client_profile_id = v_profile.id
  for update;
  if v_gig.id is null then
    raise exception 'GIG_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_gig.status <> 'open' or v_gig.is_hidden or private.gig_is_expired(v_gig) then
    raise exception 'GIG_NOT_OPEN' using errcode = 'QJ409';
  end if;
  -- OQ-4: no manual invitations while an automatic run is active.
  if exists (select 1 from public.match_runs r
             where r.gig_id = v_gig.id and r.status in ('running', 'awaiting_terms', 'paused')) then
    raise exception 'AUTO_MATCH_ACTIVE' using errcode = 'QJ409';
  end if;

  if v_note is not null and (char_length(v_note) > 500
      or v_note ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]') then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;
  if p_proposed_price_idr is not null
     and (p_proposed_price_idr < private.config_int('gig_budget_min_idr')
          or p_proposed_price_idr > private.config_int('gig_budget_max_idr')) then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;
  if p_listing_id is not null and not exists (
    select 1 from public.service_listings l
    where l.id = p_listing_id and l.owner_profile_id = p_worker_profile_id
      and l.status = 'active' and not l.is_hidden
  ) then
    raise exception 'INVALID_LISTING' using errcode = '22023';
  end if;

  perform private.expire_stale_invitations(v_gig.id);

  if exists (
    select 1 from public.invitations i
    where i.gig_id = v_gig.id and i.worker_profile_id = p_worker_profile_id
      and i.status in ('pending', 'accepted')
  ) then
    raise exception 'INVITATION_EXISTS' using errcode = 'QJ409';
  end if;
  -- Anti-spam: no re-invite soon after the worker declined or the client withdrew.
  if exists (
    select 1 from public.invitations i
    where i.gig_id = v_gig.id and i.worker_profile_id = p_worker_profile_id
      and i.status in ('declined', 'withdrawn')
      and i.updated_at > now() - make_interval(hours => private.config_int('invitation_cooldown_hours')::integer)
  ) or exists (
    -- M14: also after an engagement with this worker on this gig was cancelled.
    select 1 from public.engagements e
    where e.gig_id = v_gig.id and e.worker_profile_id = p_worker_profile_id
      and e.status = 'cancelled'
      and e.cancelled_at > now() - make_interval(hours => private.config_int('invitation_cooldown_hours')::integer)
  ) then
    raise exception 'INVITATION_COOLDOWN' using errcode = 'QJ409';
  end if;
  if (select count(*) from public.invitations i
      where i.gig_id = v_gig.id and i.status in ('pending', 'accepted'))
     >= private.config_int('manual_max_active_invitations') then
    raise exception 'INVITATION_LIMIT_REACHED' using errcode = '22023';
  end if;

  if not exists (
    select 1 from private.eligible_workers(v_gig, v_profile.id, p_worker_profile_id)
  ) then
    -- Counted (and committed, because nothing is raised) in its own bucket.
    perform private.check_rate_limit(
      'invitation_ineligible', v_profile.id::text,
      private.config_int('invitation_ineligible_per_hour')::integer, interval '1 hour'
    );
    return null;
  end if;

  perform set_config('qerjaan.invitation_actor', v_profile.id::text, true);
  insert into public.invitations (
    gig_id, client_profile_id, worker_profile_id, listing_id, note,
    proposed_price_idr, expires_at
  ) values (
    v_gig.id, v_profile.id, p_worker_profile_id, p_listing_id, v_note,
    p_proposed_price_idr,
    now() + make_interval(hours => private.config_int('manual_invitation_expiry_hours')::integer)
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Due work (pg_cron, every minute). Idempotent; bounded batches.
-- ---------------------------------------------------------------------------
create function private.process_due_work()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expired integer := 0;
  v_abandoned integer := 0;
  v_gigs integer := 0;
  v_runs integer := 0;
  v_failed integer := 0;
  v_pruned integer;
  v_row record;
begin
  perform set_config('qerjaan.invitation_actor', '', true);
  perform set_config('qerjaan.engagement_actor', '', true);

  -- Each item in its own subtransaction, gig locked before invitation (the
  -- repo's lock order); a locked gig is skipped until the next minute and one
  -- failure never rolls back the batch (security review).

  -- Invitations past their expiry (triggers advance runs, notify the client).
  for v_row in
    select i.id, i.gig_id from public.invitations i
    where i.status = 'pending' and i.expires_at <= now()
    order by i.expires_at limit 500
  loop
    begin
      perform 1 from public.gig_requests g where g.id = v_row.gig_id for update skip locked;
      if found then
        update public.invitations set status = 'expired'
        where id = v_row.id and status = 'pending' and expires_at <= now();
        if found then v_expired := v_expired + 1; end if;
      end if;
    exception when others then
      v_failed := v_failed + 1;
    end;
  end loop;

  -- Accepted invitations past the terms deadline (OQ-6).
  for v_row in
    select i.id, i.gig_id from public.invitations i
    where i.status = 'accepted'
      and i.responded_at + make_interval(hours => private.config_int('terms_confirmation_timeout_hours')::integer) <= now()
    order by i.responded_at limit 500
  loop
    begin
      perform 1 from public.gig_requests g where g.id = v_row.gig_id for update skip locked;
      if found then
        update public.invitations set status = 'abandoned' where id = v_row.id and status = 'accepted';
        if found then v_abandoned := v_abandoned + 1; end if;
      end if;
    exception when others then
      v_failed := v_failed + 1;
    end;
  end loop;

  -- Open gigs past their date or 30-day window (OQ-12).
  for v_row in
    select g.id from public.gig_requests g
    where g.status = 'open' and private.gig_is_expired(g)
    limit 500
  loop
    begin
      update public.gig_requests g set status = 'expired', closed_at = now()
      where g.id = v_row.id and g.status = 'open';
      if found then v_gigs := v_gigs + 1; end if;
    exception when others then
      v_failed := v_failed + 1;
    end;
  end loop;

  -- Running runs with no live invitation.
  for v_row in
    select r.id from public.match_runs r
    where r.status = 'running'
      and not exists (select 1 from public.invitations i
                      where i.match_run_id = r.id and i.status = 'pending')
    limit 100
  loop
    begin
      perform private.advance_match_run(v_row.id);
      v_runs := v_runs + 1;
    exception when others then
      v_failed := v_failed + 1;
    end;
  end loop;

  -- Housekeeping: old rate-limit windows (longest window: one hour) and the
  -- scheduler's own run log.
  delete from private.rate_limits where window_start < now() - interval '1 day';
  get diagnostics v_pruned = row_count;
  delete from cron.job_run_details where end_time < now() - interval '7 days';

  return jsonb_build_object('expired_invitations', v_expired, 'abandoned_terms', v_abandoned,
                            'expired_gigs', v_gigs, 'runs_checked', v_runs,
                            'pruned_rate_limits', v_pruned, 'failed', v_failed);
end;
$$;

revoke all on function private.process_due_work() from public, anon, authenticated;

select cron.schedule('qerjaan-process-due-work', '* * * * *', 'select private.process_due_work()');
