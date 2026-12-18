import { getPublicEnv } from "@/lib/env";

export const AVATAR_BUCKET = "avatars";

const AVATAR_PATH =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;

/** `{profile_id}/{uuid}.webp`, the only shape the storage policy accepts. */
export function isAvatarPath(path: string): boolean {
  return AVATAR_PATH.test(path);
}

/** Public URL of a stored avatar, or null for a missing or malformed path. */
export function avatarUrl(
  path: string | null | undefined,
  baseUrl = getPublicEnv().NEXT_PUBLIC_SUPABASE_URL,
): string | null {
  if (!path || !isAvatarPath(path)) return null;
  return `${baseUrl.replace(/\/$/, "")}/storage/v1/object/public/${AVATAR_BUCKET}/${path}`;
}
