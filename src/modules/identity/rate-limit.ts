import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * App-level limits on sign-in, sign-up, reset and resend (M20). Supabase Auth
 * only sees this server's IP, so we key limits by the visitor's IP (set by the
 * hosting provider) and by email. Only this module calls the limiter, with
 * the server's secret key (ADR-3 exception): a function anyone could call
 * would let them use up someone else's limit.
 *
 * Emails and IPs are never stored: only keyed hashes (HMAC with the server
 * secret), so a leaked table cannot be reversed by guessing.
 */
function keyedHash(value: string): string {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is required");
  return createHmac("sha256", secret).update(value).digest("hex");
}

/**
 * The visitor's IP as the hosting provider reports it. On Vercel these
 * headers are set by Vercel itself (a visitor cannot spoof them). Elsewhere
 * (local runs) there may be none: then everyone shares an "unknown" bucket,
 * so a missing IP never means "no limit". IPv6 is grouped by /64, the block
 * one customer usually gets.
 */
async function clientIpKey(): Promise<string> {
  const h = await headers();
  const raw =
    h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip")?.trim() ||
    (process.env.VERCEL
      ? null
      : h.get("x-forwarded-for")?.split(",")[0]?.trim()) ||
    null;
  if (!raw) return "ip:unknown";
  if (raw.includes(":")) {
    const parts = raw.split(":").filter((p) => p !== "");
    return `ip6:${parts.slice(0, 4).join(":")}`;
  }
  return `ip:${raw}`;
}

export type AuthAction = "sign_in" | "sign_up" | "email";

async function call(
  action: AuthAction,
  email: string | null,
  charge: boolean,
): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc(
    "consume_auth_rate_limit",
    {
      p_action: action,
      p_email_hash: email ? keyedHash(email.trim().toLowerCase()) : undefined,
      p_ip_hash: keyedHash(await clientIpKey()),
      p_charge: charge,
    },
  );
  if (error) {
    console.error("auth rate limit failed", { code: error.code });
    return false;
  }
  return data === true;
}

/**
 * True when this attempt is within the limits. Counts nothing: only attempts
 * that got past the CAPTCHA are charged (chargeAuthAttempt), so a bot without
 * a solved CAPTCHA cannot use up someone else's limit. Fails closed.
 */
export function allowAuthAttempt(
  action: AuthAction,
  email: string | null,
): Promise<boolean> {
  return call(action, email, false);
}

/**
 * Counts one attempt that Supabase Auth accepted past its CAPTCHA check. For
 * sign-in, call it only for a wrong password.
 */
export async function chargeAuthAttempt(
  action: AuthAction,
  email: string | null,
): Promise<void> {
  await call(action, email, true);
}
