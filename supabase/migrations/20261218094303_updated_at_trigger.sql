-- M2: shared trigger that maintains `updated_at` columns.
-- Usage in later migrations:
--   create trigger set_updated_at before update on public.<table>
--     for each row execute function private.set_updated_at();

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Triggers fire without the caller needing EXECUTE, so nobody needs a grant.
revoke all on function private.set_updated_at() from public, anon, authenticated;
