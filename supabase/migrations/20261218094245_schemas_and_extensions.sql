-- M2: schemas and extensions (docs/DATA_MODEL.md §1).
--
-- * `extensions` holds extensions, as Supabase recommends, never `public`.
-- * `private` holds helper functions and internal tables. It is NOT exposed
--   through the Data API (only `public` and `graphql_public` are, see
--   supabase/config.jsonc `api.schemas`).

create schema if not exists extensions;

-- Geospatial types, ST_DWithin and GiST indexes (MAT-08).
create extension if not exists postgis with schema extensions;

-- Trigram search for skill names and aliases (SK-02).
create extension if not exists pg_trgm with schema extensions;

create schema if not exists private;
comment on schema private is
  'Internal helpers and tables. Not exposed through the Data API. Access is granted per function.';

-- Nobody gets anything in `private` by default.
revoke all on schema private from public, anon, authenticated;

-- RLS policies run as the calling role, so `authenticated` must be able to
-- resolve helper functions used in policies (e.g. private.is_moderator()).
-- USAGE alone grants nothing: each function still needs an explicit EXECUTE
-- grant, and tests enforce an allowlist (supabase/tests/002_security_guards.test.sql).
grant usage on schema private to authenticated, service_role;
