import { z } from "zod";

/**
 * Environment variable schemas. Values are validated on first use, so a
 * misconfigured deployment fails with a clear message instead of at a random
 * call site, and static builds that never touch Supabase don't need them.
 *
 * Secrets must never use the NEXT_PUBLIC_ prefix.
 */
export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export const serverEnvSchema = publicEnvSchema.extend({
  // Supabase secret key (replaces the service-role key). Server only, via
  // lib/supabase/admin: avatar uploads (M3), jobs (M16), moderation (M18).
  SUPABASE_SECRET_KEY: z.string().min(1).optional(),
  JOBS_SECRET: z.string().min(32).optional(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseEnv<S extends z.ZodType>(
  schema: S,
  source: Record<string, string | undefined>,
): z.infer<S> {
  // Treat empty strings (common in .env files) as unset.
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, v]) => v !== undefined && v !== ""),
  );
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return result.data;
}

let cachedPublicEnv: PublicEnv | undefined;

/**
 * Public env for both server and browser code. Each variable is referenced
 * explicitly because Next.js only inlines `process.env.NEXT_PUBLIC_*` when it
 * sees the full name.
 */
export function getPublicEnv(): PublicEnv {
  cachedPublicEnv ??= parseEnv(publicEnvSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  return cachedPublicEnv;
}
