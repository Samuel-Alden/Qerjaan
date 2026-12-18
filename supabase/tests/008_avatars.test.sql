-- M3 (ID-05): avatars bucket, storage access and set_my_avatar().
-- Only the server writes avatar files (secret key; M3 security review H1).
-- Here the test superuser plays the server when it inserts objects.
begin;
select plan(21);

select tests.create_user('ana');
select tests.create_user('ben');

select tests.authenticate_as('ana');
select public.complete_onboarding('individual', 'Ana', null, true, true, false);
reset role;
select tests.authenticate_as('ben');
select public.complete_onboarding('individual', 'Ben', null, true, true, false);
reset role;

select set_config('t.ana', (select id::text from public.profiles where display_name = 'Ana'), true);
select set_config('t.ben', (select id::text from public.profiles where display_name = 'Ben'), true);
select set_config('t.ana_obj', current_setting('t.ana') || '/11111111-1111-4111-8111-111111111111.webp', true);
select set_config('t.ana_obj2', current_setting('t.ana') || '/22222222-2222-4222-8222-222222222222.webp', true);
select set_config('t.ben_obj', current_setting('t.ben') || '/33333333-3333-4333-8333-333333333333.webp', true);

-- The server stores processed files.
insert into storage.objects (bucket_id, name, metadata) values
  ('avatars', current_setting('t.ana_obj'), '{"mimetype": "image/webp"}'),
  ('avatars', current_setting('t.ana_obj2'), '{"mimetype": "image/webp"}'),
  ('avatars', current_setting('t.ben_obj'), '{"mimetype": "image/webp"}');

-- ---------------------------------------------------------------------------
-- Bucket configuration
-- ---------------------------------------------------------------------------
select is(
  (select public from storage.buckets where id = 'avatars'), true,
  'the avatars bucket is public-read'
);
select is(
  (select allowed_mime_types from storage.buckets where id = 'avatars'), array['image/webp'],
  'the avatars bucket only accepts WebP (the server re-encodes uploads)'
);
select is(
  (select file_size_limit from storage.buckets where id = 'avatars'), 2097152::bigint,
  'the avatars bucket caps files at 2 MB'
);
select is(
  (select count(*)::int from pg_policy
   where polrelid = 'storage.objects'::regclass and polname like 'avatars%'), 0,
  'no storage policy gives users access to avatar files'
);

-- ---------------------------------------------------------------------------
-- Users have no Storage API rights on the bucket (H1)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('ana');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', current_setting('t.ana') || '/44444444-4444-4444-8444-444444444444.webp') $$,
  '42501', null,
  'a user cannot upload directly, even into their own folder'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'), 0,
  'a user cannot list avatar files, even their own'
);
-- (Direct SQL deletes are blocked for everyone by storage.protect_delete;
-- deletion through the Storage API is denied by having no DELETE policy.)
update storage.objects set name = current_setting('t.ana') || '/55555555-5555-4555-8555-555555555555.webp'
where bucket_id = 'avatars';
reset role;
select is(
  (select count(*)::int from storage.objects
   where name in (current_setting('t.ana_obj'), current_setting('t.ana_obj2'), current_setting('t.ben_obj'))),
  3,
  'a user cannot rename avatar files'
);

select tests.authenticate_as_anon();
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', current_setting('t.ana') || '/66666666-6666-4666-8666-666666666666.webp') $$,
  '42501', null,
  'anon cannot upload'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'), 0,
  'anon cannot list avatar files through the API'
);
reset role;

select tests.authenticate_as('ana');
select throws_ok(
  $$ select private.is_own_avatar_path(current_setting('t.ana_obj')) $$,
  '42501', null,
  'the path helper is not callable through the API'
);
reset role;

-- ---------------------------------------------------------------------------
-- set_my_avatar()
-- ---------------------------------------------------------------------------
select tests.authenticate_as('ben');
select throws_ok(
  $$ select public.set_my_avatar(current_setting('t.ana_obj')) $$,
  '22023', 'INVALID_AVATAR_PATH',
  'a user cannot point their profile at someone else''s file'
);
select throws_ok(
  $$ select public.set_my_avatar('../' || current_setting('t.ben_obj')) $$,
  '22023', 'INVALID_AVATAR_PATH',
  'malformed paths are rejected'
);
select throws_ok(
  $$ select public.set_my_avatar(current_setting('t.ben') || '/photo.html') $$,
  '22023', 'INVALID_AVATAR_PATH',
  'only uuid-named .webp paths are accepted'
);
reset role;

select tests.authenticate_as('ana');
select throws_ok(
  $$ select public.set_my_avatar(current_setting('t.ana') || '/99999999-9999-4999-8999-999999999999.webp') $$,
  'P0002', 'AVATAR_NOT_FOUND',
  'the file must exist'
);
select is(
  public.set_my_avatar(current_setting('t.ana_obj')), null,
  'setting the first avatar returns no previous path'
);
select is(
  (select avatar_path from public.get_my_profile()), current_setting('t.ana_obj'),
  'the profile points at the avatar'
);
select is(
  public.set_my_avatar(current_setting('t.ana_obj2')), current_setting('t.ana_obj'),
  'replacing the avatar returns the old path for deletion'
);
select is(
  public.set_my_avatar(null), current_setting('t.ana_obj2'),
  'removing the avatar returns the old path for deletion'
);
select throws_ok(
  $$ update public.profiles set avatar_path = current_setting('t.ben_obj') $$,
  '42501', null,
  'avatar_path cannot be written directly'
);
reset role;

update public.profiles set status = 'suspended' where display_name = 'Ana';
select tests.authenticate_as('ana');
select throws_ok(
  $$ select public.set_my_avatar(null) $$,
  '42501', 'PROFILE_NOT_ACTIVE',
  'a suspended user cannot change their avatar'
);
reset role;

select tests.authenticate_as_anon();
select throws_ok(
  $$ select public.set_my_avatar(null) $$,
  '42501', null,
  'anon cannot call set_my_avatar'
);
reset role;

select * from finish();
rollback;
