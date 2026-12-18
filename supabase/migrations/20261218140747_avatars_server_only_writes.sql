-- M3 security review (H1): users could upload any bytes labelled image/webp
-- straight to their own avatar folder through the Storage API, bypassing the
-- server's re-encoding (which removes EXIF/GPS metadata), then publish them
-- with set_my_avatar(). Decision (product owner, 2026-12-18): only the server
-- writes avatar files, with the secret key, in one server-only module
-- (src/modules/profiles/avatar-storage.ts; ADR-3 amended).
--
-- Users keep no Storage API rights on the bucket: no insert, select or delete.
-- Public files are still served by URL (public bucket, no policy needed).

drop policy avatars_insert_own on storage.objects;
drop policy avatars_select_own on storage.objects;
drop policy avatars_delete_own on storage.objects;

-- Only set_my_avatar() (security definer, owned by postgres) uses it now.
revoke execute on function private.is_own_avatar_path(text) from authenticated;
