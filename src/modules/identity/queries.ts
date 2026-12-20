import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hasRecoveryMarker } from "./recovery-marker";

export type CurrentUser = {
  id: string;
  email: string | null;
};

/**
 * The verified signed-in user, or null. Uses getClaims(), which validates the
 * token; never trust getSession() on the server (cookies can be forged).
 *
 * Reads cookies, so callers must render inside a <Suspense> boundary
 * (Cache Components).
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  // getClaims() reads the clock to check token expiry. With partial
  // prefetching, Next.js needs the request to be explicit before that
  // (docs: messages/next-prerender-runtime-current-time). Session checks are
  // per request anyway, so this costs nothing.
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
  };
}

/** Like getCurrentUser(), but redirects signed-out visitors to sign in. */
export async function requireUser(nextPath: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(nextPath)}`);
  }
  return user;
}

/**
 * True when the signed-in user opened a password-reset link in the last 15
 * minutes (a signed marker set when the link was used): they cannot know
 * their old password then. Any other session must confirm it (M20).
 */
export async function isRecoverySession(): Promise<boolean> {
  const user = await getCurrentUser();
  return user ? hasRecoveryMarker(user.id) : false;
}
