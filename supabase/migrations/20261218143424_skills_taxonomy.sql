-- M4 (SK-01, SK-02): skills taxonomy and the skills a worker offers.
--
-- A skill is "usable" when it and its category are active and `allowed`.
-- Only usable skills are visible through the API, searchable and selectable.
-- `restricted`/`prohibited` exist for the legal policy (PRD §9.2, PRD-6); new
-- rows default to `restricted`, so nothing becomes selectable by accident.
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE / WORKER_NOT_ENABLED,
--              22023 TOO_MANY_SKILLS / SKILL_NOT_AVAILABLE

create type public.policy_status as enum ('allowed', 'restricted', 'prohibited');

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name_id text not null check (char_length(btrim(name_id)) between 1 and 80),
  name_en text not null check (char_length(btrim(name_en)) between 1 and 80),
  sort_order smallint not null default 0,
  policy_status public.policy_status not null default 'restricted',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete restrict,
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name_id text not null check (char_length(btrim(name_id)) between 1 and 80),
  name_en text not null check (char_length(btrim(name_en)) between 1 and 80),
  sort_order smallint not null default 0,
  policy_status public.policy_status not null default 'restricted',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index skills_category_id_idx on public.skills (category_id);
create index skills_name_id_trgm_idx
  on public.skills using gin (lower(name_id) extensions.gin_trgm_ops);

-- Synonyms that map to one canonical skill (SK-02). Stored lower-case.
create table public.skill_aliases (
  id uuid primary key default gen_random_uuid(),
  skill_id uuid not null references public.skills (id) on delete cascade,
  alias text not null unique
    check (alias = lower(btrim(alias)) and char_length(alias) between 2 and 60),
  created_at timestamptz not null default now()
);

create index skill_aliases_skill_id_idx on public.skill_aliases (skill_id);
create index skill_aliases_alias_trgm_idx
  on public.skill_aliases using gin (alias extensions.gin_trgm_ops);

create table public.profile_skills (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (profile_id, skill_id)
);

create index profile_skills_skill_id_idx on public.profile_skills (skill_id);

create trigger set_updated_at
  before update on public.categories
  for each row execute function private.set_updated_at();
create trigger set_updated_at
  before update on public.skills
  for each row execute function private.set_updated_at();

alter table public.categories enable row level security;
alter table public.skills enable row level security;
alter table public.skill_aliases enable row level security;
alter table public.profile_skills enable row level security;

-- Read access. Policies chain through the RLS of the referenced tables, so
-- a skill is visible only if its category is, and a profile skill only if the
-- skill and the (active) profile are.
grant select (id, slug, name_id, name_en, sort_order)
  on public.categories to anon, authenticated;
grant select (id, category_id, slug, name_id, name_en, sort_order)
  on public.skills to anon, authenticated;
grant select (id, skill_id, alias) on public.skill_aliases to anon, authenticated;
grant select (profile_id, skill_id) on public.profile_skills to anon, authenticated;

create policy categories_select_usable
  on public.categories for select to anon, authenticated
  using (is_active and policy_status = 'allowed');

create policy skills_select_usable
  on public.skills for select to anon, authenticated
  using (
    is_active and policy_status = 'allowed'
    and exists (select 1 from public.categories c where c.id = skills.category_id)
  );

create policy skill_aliases_select_usable
  on public.skill_aliases for select to anon, authenticated
  using (exists (select 1 from public.skills s where s.id = skill_aliases.skill_id));

-- Public: usable skills of active, worker-enabled profiles.
create policy profile_skills_select_public
  on public.profile_skills for select to anon, authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = profile_skills.profile_id and p.is_worker_enabled
    )
    and exists (select 1 from public.skills s where s.id = profile_skills.skill_id)
  );

-- Own rows, but only for usable skills: a skill restricted later is hidden
-- from its owner too (the next save removes the row).
create policy profile_skills_select_own
  on public.profile_skills for select to authenticated
  using (
    profile_id = (select private.current_profile_id())
    and exists (select 1 from public.skills s where s.id = profile_skills.skill_id)
  );

create policy profile_skills_select_moderator
  on public.profile_skills for select to authenticated
  using ((select private.is_moderator()));

-- Search usable skills by name or synonym, tolerating typos (SK-02).
-- Invoker rights: RLS decides what is usable. Signed-in users only for now;
-- anonymous search arrives with listing browse (M7).
create function public.search_skills(p_query text, p_limit integer default 10)
returns table (
  id uuid,
  slug text,
  name_id text,
  name_en text,
  category_id uuid,
  category_name_id text,
  matched_alias text,
  score real
)
language sql
stable
set search_path = ''
as $$
  with input as (
    select lower(btrim(coalesce(p_query, ''))) as q,
           least(greatest(coalesce(p_limit, 10), 1), 20) as lim
  ),
  pattern as (
    -- Escape LIKE wildcards so user input is matched literally.
    select q, lim,
           '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat
    from input
    where char_length(q) between 2 and 60
  ),
  candidates as (
    select s.id, null::text as alias,
           greatest(
             case when lower(s.name_id) like p.pat or lower(s.name_en) like p.pat then 1.0 else 0 end,
             extensions.word_similarity(p.q, lower(s.name_id)),
             extensions.word_similarity(p.q, lower(s.name_en))
           )::real as score
    from public.skills s, pattern p
    union all
    select a.skill_id, a.alias,
           greatest(
             case when a.alias like p.pat then 0.95 else 0 end,
             extensions.word_similarity(p.q, a.alias)
           )::real
    from public.skill_aliases a, pattern p
  ),
  best as (
    select distinct on (c.id) c.id, c.alias, c.score
    from candidates c
    where c.score > 0.5
    order by c.id, c.score desc, c.alias nulls first
  )
  select s.id, s.slug, s.name_id, s.name_en, s.category_id, cat.name_id,
         b.alias, b.score
  from best b
  join public.skills s on s.id = b.id
  join public.categories cat on cat.id = s.category_id
  order by b.score desc, s.name_id
  limit (select lim from pattern);
$$;

revoke all on function public.search_skills(text, integer) from public, anon, authenticated;
grant execute on function public.search_skills(text, integer) to authenticated;

-- Replaces the caller's skills with the given set (at most 20, all usable).
create function public.set_my_skills(p_skill_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_is_worker boolean;
  v_ids uuid[];
  v_usable integer;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select p.id, p.is_worker_enabled into v_profile_id, v_is_worker
  from public.profiles p
  where p.owner_user_id = auth.uid() and p.status = 'active'
  for update;

  if v_profile_id is null then
    raise exception 'PROFILE_NOT_ACTIVE' using errcode = '42501';
  end if;
  -- Cheap bound before any array work (the real limit is checked below).
  if cardinality(p_skill_ids) > 100 then
    raise exception 'TOO_MANY_SKILLS' using errcode = '22023';
  end if;
  if not v_is_worker then
    raise exception 'WORKER_NOT_ENABLED' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct x), '{}') into v_ids
  from unnest(coalesce(p_skill_ids, '{}')) as x
  where x is not null;

  if cardinality(v_ids) > 20 then
    raise exception 'TOO_MANY_SKILLS' using errcode = '22023';
  end if;

  -- FOR SHARE: a concurrent policy change to these skills waits for us, so a
  -- skill cannot be restricted between this check and the insert.
  select count(*) into v_usable
  from (
    select s.id
    from public.skills s
    join public.categories c on c.id = s.category_id
    where s.id = any (v_ids)
      and s.is_active and s.policy_status = 'allowed'
      and c.is_active and c.policy_status = 'allowed'
    for share of s, c
  ) usable;

  if v_usable <> cardinality(v_ids) then
    raise exception 'SKILL_NOT_AVAILABLE' using errcode = '22023';
  end if;

  delete from public.profile_skills ps
  where ps.profile_id = v_profile_id and not (ps.skill_id = any (v_ids));

  insert into public.profile_skills (profile_id, skill_id)
  select v_profile_id, x from unnest(v_ids) as x
  on conflict do nothing;

  return cardinality(v_ids);
end;
$$;

revoke all on function public.set_my_skills(uuid[]) from public, anon, authenticated;
grant execute on function public.set_my_skills(uuid[]) to authenticated;
