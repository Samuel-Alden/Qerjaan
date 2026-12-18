-- M2: staff roles (ADR-11, docs/DATA_MODEL.md §3.1).
--
-- Moderator/admin rights live in this table, never in JWT user_metadata,
-- which users can edit themselves. Rows are granted only by a migration or,
-- from M18, by an audited admin action. There is no INSERT/UPDATE/DELETE
-- grant for anon or authenticated.

create type public.staff_role as enum ('moderator', 'admin');

create table public.staff_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.staff_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

comment on table public.staff_roles is
  'Moderator/admin rights (ADR-11). Users can read only their own rows; no client writes.';

alter table public.staff_roles enable row level security;

grant select on public.staff_roles to authenticated;

create policy staff_roles_select_own
  on public.staff_roles
  for select
  to authenticated
  using (user_id = (select auth.uid()));

-- True when the caller holds the moderator or admin role.
-- SECURITY DEFINER so policies can call it without granting SELECT on other
-- users' staff rows; search_path is empty and every name is qualified.
create function private.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_roles sr
    where sr.user_id = (select auth.uid())
      and sr.role in ('moderator', 'admin')
  );
$$;

-- True when the caller holds the admin role.
create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_roles sr
    where sr.user_id = (select auth.uid())
      and sr.role = 'admin'
  );
$$;

revoke all on function private.is_moderator() from public, anon, authenticated;
revoke all on function private.is_admin() from public, anon, authenticated;

-- Allowlisted for use inside RLS policies.
grant execute on function private.is_moderator() to authenticated;
grant execute on function private.is_admin() to authenticated;
