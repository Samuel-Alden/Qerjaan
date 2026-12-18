-- M2: schemas and extensions are installed where the architecture expects.
begin;
select plan(6);

select has_extension('extensions', 'postgis', 'PostGIS is installed in the extensions schema');
select has_extension('extensions', 'pg_trgm', 'pg_trgm is installed in the extensions schema');
select has_schema('private', 'private schema exists');

select ok(
  not has_schema_privilege('anon', 'private', 'usage'),
  'anon has no usage on the private schema'
);
select ok(
  not has_schema_privilege('public', 'private', 'usage')
    and not has_schema_privilege('public', 'private', 'create'),
  'PUBLIC has no privileges on the private schema'
);
select ok(
  not has_schema_privilege('authenticated', 'private', 'create'),
  'authenticated cannot create objects in the private schema'
);

select * from finish();
rollback;
