import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { AVATAR_BUCKET, isAvatarPath } from "./avatar-url";

/*
 * The only code that writes avatar files (ADR-3 amendment, M3 security review).
 * Users have no write access to the avatars bucket, so every published avatar
 * has gone through processAvatarImage (re-encoded, metadata removed).
 * Callers must have checked that `path` is in the signed-in user's own folder.
 */

/** Stores an already re-encoded avatar. Never overwrites an existing file. */
export async function storeAvatarObject(
  path: string,
  data: Buffer,
): Promise<boolean> {
  if (!isAvatarPath(path)) return false;
  const { error } = await createAdminClient()
    .storage.from(AVATAR_BUCKET)
    .upload(path, data, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: false,
    });
  if (error) console.error("avatar_store_failed", { path, code: error.name });
  return !error;
}

/**
 * Deletes an avatar that is no longer referenced. Best effort: a failure is
 * logged (path only) and the orphan is left for a later cleanup job.
 */
export async function deleteAvatarObject(path: string | null): Promise<void> {
  if (!path || !isAvatarPath(path)) return;
  try {
    const { data, error } = await createAdminClient()
      .storage.from(AVATAR_BUCKET)
      .remove([path]);
    if (error || data?.length !== 1) {
      console.error("avatar_delete_failed", { path, code: error?.name });
    }
  } catch {
    console.error("avatar_delete_failed", { path });
  }
}
