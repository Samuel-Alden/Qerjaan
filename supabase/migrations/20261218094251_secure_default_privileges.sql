-- M2: fail-closed default privileges (docs/SECURITY_AND_PRIVACY.md §4).
--
-- Supabase's default setup grants anon and authenticated full access to every
-- new table, sequence and function that the `postgres` role creates in
-- `public`. Combined with a forgotten RLS policy, that leaks data through the
-- Data API. Revoke those defaults so every object must be granted explicitly
-- in its own migration.
--
-- Note: PostgreSQL also grants EXECUTE on new functions to PUBLIC. That is a
-- built-in default that a schema-scoped ALTER DEFAULT PRIVILEGES cannot remove,
-- so every function migration must `revoke execute ... from public, anon,
-- authenticated` itself. A guard test fails if any function in `public` or
-- `private` is executable by anon, or by authenticated outside an allowlist.

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated;
