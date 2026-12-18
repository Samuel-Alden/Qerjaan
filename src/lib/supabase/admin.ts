import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv, parseEnv, serverEnvSchema } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Privileged Supabase client: it bypasses RLS. ESLint allows importing it only
 * where ADR-3 permits (avatar storage, jobs, moderation). Never pass its
 * results to the browser without filtering, and never use it to act on behalf
 * of a user without checking that user's rights first.
 */
export function createAdminClient() {
  const env = parseEnv(serverEnvSchema, {
    NEXT_PUBLIC_SUPABASE_URL: getPublicEnv().NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      getPublicEnv().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  });
  if (!env.SUPABASE_SECRET_KEY) {
    throw new Error(
      "Invalid environment configuration: SUPABASE_SECRET_KEY is required",
    );
  }
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
