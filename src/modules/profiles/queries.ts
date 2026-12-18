import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { profileIdSchema } from "./schemas";

export type MyProfile =
  Database["public"]["Functions"]["get_my_profile"]["Returns"][number];

export type PublicProfile =
  Database["public"]["Views"]["public_profiles"]["Row"];

/**
 * The signed-in user's own profile (with owner-only fields), or null before
 * onboarding. Callers must have verified the user first (requireUser).
 */
export async function getMyProfile(): Promise<MyProfile | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_profile");
  if (error) throw new Error(`get_my_profile failed: ${error.code}`);
  return data?.[0] ?? null;
}

/** A public profile by id, or null if it does not exist or is not active. */
export async function getPublicProfile(
  id: string,
): Promise<PublicProfile | null> {
  const parsed = profileIdSchema.safeParse(id);
  if (!parsed.success) return null;

  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("public_profiles")
    .select(
      "id, account_type, display_name, bio, avatar_path, area_label, is_client_enabled, is_worker_enabled, is_contact_verified, business_verification_state, completed_engagements_count, member_since",
    )
    .eq("id", parsed.data)
    .maybeSingle();
  if (error) throw new Error(`public_profiles failed: ${error.code}`);
  return data;
}
