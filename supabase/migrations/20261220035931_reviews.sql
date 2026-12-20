-- M17 (ENG-06, OQ-10): reviews and reputation.
--
-- Approved: OQ-10 1–5 stars + optional text, not editable, hidden until both
-- parties have reviewed or 14 days have passed. Product owner (2026-12-20):
-- reviews can be written for 14 days after completion (the window closes at
-- the reveal); profiles show an average from 3 visible reviews ("Baru"
-- before that); reviews feed the 10 % reliability part of matching from the
-- same threshold (scoring v1.1); profiles show the summary and the revealed
-- reviews, separately as a worker and as a client.
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE,
--   QJ409 REVIEW_EXISTS / REVIEW_WINDOW_CLOSED / NOT_COMPLETED,
--   QJ429 RATE_LIMITED, P0002 ENGAGEMENT_NOT_FOUND,
--   22023 INVALID_RATING / INVALID_REVIEW / INVALID_ARGUMENT

alter type public.notification_type add value if not exists 'review_requested';
alter type public.notification_type add value if not exists 'review_revealed';

insert into public.app_config (key, value, description) values
  ('review_window_days', '14',
   'Days after completion during which reviews can be written; the reveal happens then at the latest (M17, OQ-10).'),
  ('review_min_count', '3',
   'Visible reviews before a profile shows an average instead of "Baru", and before reviews affect matching (M17).'),
  ('review_writes_per_hour', '30',
   'Reviews submitted per profile per hour (M17).')
on conflict (key) do nothing;
update public.app_config set value = '"v1.1"', updated_at = now() where key = 'scoring_version';
-- (review_reveal_days from the M2 defaults keeps its value of 14; the
-- window setting above is the one the code uses.)

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.engagements (id) on delete cascade,
  reviewer_profile_id uuid not null references public.profiles (id) on delete cascade,
  reviewee_profile_id uuid not null references public.profiles (id) on delete cascade,
  -- The reviewee's role in this engagement: workers and clients are rated
  -- separately (one profile can be both).
  reviewee_role text not null check (reviewee_role in ('worker', 'client')),
  rating smallint not null check (rating between 1 and 5),
  body text
    check (body is null
           or (body = btrim(body) and char_length(body) between 1 and 1000 and body ~ '\S'
               and body !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]')),
  -- Moderation (M18); no write path yet.
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  -- Set when the review becomes public: both submitted, or the window ended.
  revealed_at timestamptz,
  unique (engagement_id, reviewer_profile_id),
  check (reviewer_profile_id <> reviewee_profile_id)
);

-- A plain index: the visibility rule is a function the planner cannot match
-- to a partial-index predicate (security review).
create index reviews_reviewee_idx on public.reviews (reviewee_profile_id, reviewee_role);

alter table public.reviews enable row level security;
-- No API grants: reads go through the functions below (reveal rule, hidden
-- reviews, blocks).

-- Both parties are asked to review when the engagement completes.
create function private.request_reviews()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    perform private.notify(new.client_profile_id, 'review_requested', new.invitation_id, new.id);
    perform private.notify(new.worker_profile_id, 'review_requested', new.invitation_id, new.id);
  end if;
  return new;
end;
$$;

revoke all on function private.request_reviews() from public, anon, authenticated;

create trigger request_reviews
  after update of status on public.engagements
  for each row execute function private.request_reviews();

-- Reveals the given unrevealed reviews and tells each reviewee.
create function private.reveal_reviews(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
begin
  for v_row in
    update public.reviews r set revealed_at = now()
    where r.id = any (p_ids) and r.revealed_at is null
    returning r.reviewee_profile_id, r.engagement_id
  loop
    perform private.notify(v_row.reviewee_profile_id, 'review_revealed',
      (select e.invitation_id from public.engagements e where e.id = v_row.engagement_id), v_row.engagement_id);
  end loop;
end;
$$;

revoke all on function private.reveal_reviews(uuid[]) from public, anon, authenticated;

create function public.submit_review(p_engagement_id uuid, p_rating integer, p_body text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles := private.lock_my_active_profile();
  v_eng public.engagements;
  v_body text;
  v_is_client boolean;
begin
  if char_length(p_body) > 4000 then
    raise exception 'INVALID_REVIEW' using errcode = '22023';
  end if;
  v_body := nullif(btrim(p_body), '');
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'INVALID_RATING' using errcode = '22023';
  end if;
  if v_body is not null and (char_length(v_body) > 1000 or v_body !~ '\S'
      or v_body ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]') then
    raise exception 'INVALID_REVIEW' using errcode = '22023';
  end if;
  perform private.check_rate_limit(
    'review_write', v_profile.id::text,
    private.config_int('review_writes_per_hour')::integer, interval '1 hour'
  );
  select e.* into v_eng from public.engagements e
  where e.id = p_engagement_id and v_profile.id in (e.client_profile_id, e.worker_profile_id)
  for update;
  -- A blocked pair cannot review each other (same answer as a stranger).
  if v_eng.id is null or private.is_blocked(v_eng.client_profile_id, v_eng.worker_profile_id) then
    raise exception 'ENGAGEMENT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_eng.status <> 'completed' then
    raise exception 'NOT_COMPLETED' using errcode = 'QJ409';
  end if;
  if v_eng.completed_at + make_interval(days => private.config_int('review_window_days')::integer) <= now() then
    raise exception 'REVIEW_WINDOW_CLOSED' using errcode = 'QJ409';
  end if;
  if exists (select 1 from public.reviews r
             where r.engagement_id = v_eng.id and r.reviewer_profile_id = v_profile.id) then
    raise exception 'REVIEW_EXISTS' using errcode = 'QJ409';
  end if;
  v_is_client := v_profile.id = v_eng.client_profile_id;

  insert into public.reviews (engagement_id, reviewer_profile_id, reviewee_profile_id, reviewee_role, rating, body)
  values (v_eng.id, v_profile.id,
          case when v_is_client then v_eng.worker_profile_id else v_eng.client_profile_id end,
          case when v_is_client then 'worker' else 'client' end,
          p_rating, v_body);

  -- Both have reviewed: reveal both now (simultaneous reveal, OQ-10).
  if (select count(*) from public.reviews r where r.engagement_id = v_eng.id) = 2 then
    perform private.reveal_reviews(array(select r.id from public.reviews r where r.engagement_id = v_eng.id));
  end if;
end;
$$;

revoke all on function public.submit_review(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.submit_review(uuid, integer, text) to authenticated;

-- The review state of one of the caller's engagements: whether they can
-- still review, their own review, and the other's only once revealed.
create function public.get_engagement_reviews(p_engagement_id uuid)
returns table (
  can_review boolean,
  window_ends_at timestamptz,
  my_rating smallint,
  my_body text,
  my_revealed boolean,
  other_rating smallint,
  other_body text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid := private.my_active_profile_id();
  v_eng public.engagements;
  v_mine public.reviews;
  v_other public.reviews;
  v_end timestamptz;
begin
  select e.* into v_eng from public.engagements e
  where e.id = p_engagement_id and v_profile_id in (e.client_profile_id, e.worker_profile_id)
    and not private.is_blocked(e.client_profile_id, e.worker_profile_id);
  if v_eng.id is null or v_eng.status <> 'completed' then
    return;
  end if;
  v_end := v_eng.completed_at + make_interval(days => private.config_int('review_window_days')::integer);
  select r.* into v_mine from public.reviews r
  where r.engagement_id = v_eng.id and r.reviewer_profile_id = v_profile_id;
  select r.* into v_other from public.reviews r
  where r.engagement_id = v_eng.id and r.reviewer_profile_id <> v_profile_id
    and (r.revealed_at is not null or v_end <= now()) and not r.is_hidden;
  return query select
    v_mine.id is null and v_end > now(), v_end,
    v_mine.rating, v_mine.body, (v_mine.revealed_at is not null or v_end <= now()),
    v_other.rating, v_other.body;
end;
$$;

revoke all on function public.get_engagement_reviews(uuid) from public, anon, authenticated;
grant execute on function public.get_engagement_reviews(uuid) to authenticated;

-- Visible = revealed (or its window ended) and not moderation-hidden.
create function private.review_is_visible(p_review public.reviews)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not p_review.is_hidden and (
    p_review.revealed_at is not null
    or exists (select 1 from public.engagements e
               where e.id = p_review.engagement_id
                 and e.completed_at + make_interval(days => private.config_int('review_window_days')::integer) <= now())
  );
$$;

revoke all on function private.review_is_visible(public.reviews) from public, anon, authenticated;

-- Public: a profile's visible reviews in one role, newest first. Signed-in
-- viewers blocked with the profile get nothing (as for the profile itself).
create function public.get_profile_reviews(p_profile_id uuid, p_role text, p_limit integer default 20)
returns table (
  rating smallint,
  body text,
  reviewer_display_name text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_peers uuid[] := private.block_peer_ids();
begin
  if p_role is null or p_role not in ('worker', 'client') then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  if p_profile_id = any (v_peers)
     or not exists (select 1 from public.profiles p where p.id = p_profile_id and p.status = 'active') then
    return;
  end if;
  return query
  select r.rating, r.body,
         case when rv.status = 'active' then rv.display_name end,
         date_trunc('month', r.created_at)
  from public.reviews r
  join public.profiles rv on rv.id = r.reviewer_profile_id
  where r.reviewee_profile_id = p_profile_id and r.reviewee_role = p_role
    -- Reviews written by someone the viewer is blocked with are left out,
    -- here and in the summary, so neither reveals the block (security review).
    and not (r.reviewer_profile_id = any (v_peers))
    and private.review_is_visible(r)
  order by r.created_at desc, r.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

revoke all on function public.get_profile_reviews(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.get_profile_reviews(uuid, text, integer) to anon, authenticated;

-- Public: visible review totals per profile for one role (integers; the
-- average is computed by the caller). For profiles, listings and matching.
create function public.get_rating_summaries(p_profile_ids uuid[], p_role text)
returns table (profile_id uuid, review_count integer, rating_sum integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_peers uuid[] := private.block_peer_ids();
begin
  if p_role is null or p_role not in ('worker', 'client')
     or p_profile_ids is null or cardinality(p_profile_ids) > 200 then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  return query
  select r.reviewee_profile_id, count(*)::integer, sum(r.rating)::integer
  from public.reviews r
  join public.profiles p on p.id = r.reviewee_profile_id and p.status = 'active'
  where r.reviewee_profile_id = any (p_profile_ids) and r.reviewee_role = p_role
    and not (r.reviewee_profile_id = any (v_peers))
    and not (r.reviewer_profile_id = any (v_peers))
    and private.review_is_visible(r)
  group by r.reviewee_profile_id;
end;
$$;

revoke all on function public.get_rating_summaries(uuid[], text) from public, anon, authenticated;
grant execute on function public.get_rating_summaries(uuid[], text) to anon, authenticated;

-- Due work also reveals reviews whose window ended (M17).
create or replace function private.process_due_work()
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

  -- Reviews whose window ended unrevealed (M17, OQ-10).
  begin
    perform private.reveal_reviews(array(
      select r.id from public.reviews r
      join public.engagements e on e.id = r.engagement_id
      where r.revealed_at is null
        and e.completed_at + make_interval(days => private.config_int('review_window_days')::integer) <= now()
      limit 500));
  exception when others then
    v_failed := v_failed + 1;
  end;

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
