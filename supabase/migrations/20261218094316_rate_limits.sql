-- M2: Postgres-backed rate limiting (ADR-9, docs/SECURITY_AND_PRIVACY.md §7).
--
-- Fixed-window counters, one row per (bucket, subject, window). Transition
-- RPCs call private.check_rate_limit() before doing work. The table lives in
-- the unexposed `private` schema and nobody but the owner can touch it.

create table private.rate_limits (
  bucket text not null check (length(bucket) between 1 and 64),
  subject text not null check (length(subject) between 1 and 128),
  window_start timestamptz not null,
  count integer not null check (count > 0),
  primary key (bucket, subject, window_start)
);

comment on table private.rate_limits is
  'Fixed-window rate-limit counters (ADR-9). Subject is a profile id or a hashed IP, never raw personal data.';

-- Supports pruning old windows (scheduled job, M16).
create index rate_limits_window_start_idx on private.rate_limits (window_start);

alter table private.rate_limits enable row level security;
revoke all on table private.rate_limits from public, anon, authenticated;

-- Counts one attempt and raises RATE_LIMITED (SQLSTATE QJ429) when the caller
-- exceeds p_limit attempts in the current window. Because the exception rolls
-- back the increment, a blocked caller stays blocked until the window ends.
--
-- IMPORTANT (M2 security review): the increment is part of the caller's
-- transaction. If the calling RPC later fails (validation, permission, not
-- found), the increment rolls back too and the failed attempt is not counted.
-- Spam-prone actions must therefore consume their limit in a separate,
-- committed step before the transition runs (see docs/ARCHITECTURE.md §9,
-- "Rate limiting"). The first caller is built in M11.
--
-- p_now exists only so tests can control the clock. Callers must never pass
-- it, and never forward client input into it. Use one fixed p_window per
-- bucket: different windows for the same bucket produce unrelated counters.
-- Old windows are pruned by the scheduled job (M16).
create function private.check_rate_limit(
  p_bucket text,
  p_subject text,
  p_limit integer,
  p_window interval,
  p_now timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window_seconds bigint;
  v_window_start timestamptz;
  v_count integer;
begin
  if p_bucket is null or p_subject is null or p_limit is null or p_window is null or p_now is null then
    raise exception 'check_rate_limit: arguments must not be null'
      using errcode = '22004';
  end if;

  if p_limit < 1 then
    raise exception 'check_rate_limit: p_limit must be at least 1'
      using errcode = '22023';
  end if;

  v_window_seconds := extract(epoch from p_window)::bigint;
  if v_window_seconds < 1 then
    raise exception 'check_rate_limit: p_window must be at least 1 second'
      using errcode = '22023';
  end if;

  -- Integer arithmetic on epoch seconds: windows align to the Unix epoch.
  v_window_start := to_timestamp(
    (floor(extract(epoch from p_now))::bigint / v_window_seconds) * v_window_seconds
  );

  insert into private.rate_limits as rl (bucket, subject, window_start, count)
  values (p_bucket, p_subject, v_window_start, 1)
  on conflict (bucket, subject, window_start)
    do update set count = rl.count + 1
  returning rl.count into v_count;

  if v_count > p_limit then
    raise exception 'RATE_LIMITED'
      using errcode = 'QJ429',
            detail = format('bucket=%s limit=%s window=%s', p_bucket, p_limit, p_window),
            hint = 'Try again after the current window ends.';
  end if;
end;
$$;

-- Internal only: called from SECURITY DEFINER transition RPCs.
revoke all on function private.check_rate_limit(text, text, integer, interval, timestamptz)
  from public, anon, authenticated;
