-- M3 (ID-05): profile avatars and business logos.
--
-- The server re-encodes every upload to a 512x512 WebP without metadata (photo
-- EXIF can contain the GPS position of the user's home), so the bucket only
-- accepts WebP. Objects live at `{profile_id}/{uuid}.webp`; a new upload always
-- gets a new name, so objects are never overwritten (no UPDATE policy).
--
-- Error codes: 42501 NOT_AUTHENTICATED / PROFILE_NOT_ACTIVE,
--              22023 INVALID_AVATAR_PATH, P0002 AVATAR_NOT_FOUND

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2 * 1024 * 1024, array['image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- True when `object_name` is a well-formed avatar path inside the caller's own
-- folder and the caller's profile is active.
create function private.is_own_avatar_path(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.owner_user_id = (select auth.uid())
      and p.status = 'active'
      and object_name ~ ('^' || p.id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$')
  );
$$;

revoke all on function private.is_own_avatar_path(text) from public, anon, authenticated;
grant execute on function private.is_own_avatar_path(text) to authenticated;

-- Public bucket: files are served by URL without policies. These policies only
-- govern the Storage API for signed-in users: upload, see and delete files in
-- their own folder. Nobody can list or touch other users' folders.
create policy avatars_insert_own
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'avatars' and (select private.is_own_avatar_path(name)));

create policy avatars_select_own
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select private.current_profile_id())::text);

create policy avatars_delete_own
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select private.current_profile_id())::text);

-- Points the caller's profile at an uploaded avatar (or clears it with null)
-- and returns the previous path, so the server can delete the old file.
create function public.set_my_avatar(p_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_old_path text;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select p.id, p.avatar_path into v_profile_id, v_old_path
  from public.profiles p
  where p.owner_user_id = auth.uid() and p.status = 'active'
  for update;

  if v_profile_id is null then
    raise exception 'PROFILE_NOT_ACTIVE' using errcode = '42501';
  end if;

  if p_path is not null then
    if not private.is_own_avatar_path(p_path) then
      raise exception 'INVALID_AVATAR_PATH' using errcode = '22023';
    end if;
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'avatars' and o.name = p_path
    ) then
      raise exception 'AVATAR_NOT_FOUND' using errcode = 'P0002';
    end if;
  end if;

  update public.profiles set avatar_path = p_path where id = v_profile_id;
  return v_old_path;
end;
$$;

revoke all on function public.set_my_avatar(text) from public, anon, authenticated;
grant execute on function public.set_my_avatar(text) to authenticated;
