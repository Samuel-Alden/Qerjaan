import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

/** Reads the local stack's keys from .env.local (test machine only). */
function localEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
  return env;
}

/** Service-role client for the local stack only (never a hosted project). */
function localAdmin() {
  const env = localEnv();
  const host = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("e2e admin helpers run against the local stack only");
  }
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false },
  });
}

async function userIdOf(email: string): Promise<string> {
  const { data, error } = await localAdmin().auth.admin.listUsers({
    perPage: 1000,
  });
  if (error) throw error;
  const user = data.users.find((u) => u.email === email);
  if (!user) throw new Error(`no user ${email}`);
  return user.id;
}

/** Makes an account look like one created before M19 (no acceptance). */
export async function clearLegalAcceptance(email: string) {
  const admin = localAdmin();
  const { data: profile, error } = await admin
    .from("profiles")
    .select("id")
    .eq("owner_user_id", await userIdOf(email))
    .single();
  if (error) throw error;
  const { error: updateError } = await admin
    .from("profile_private")
    .update({ terms_accepted_version: null, terms_accepted_at: null })
    .eq("profile_id", profile.id);
  if (updateError) throw updateError;
}

/**
 * Grants a staff role, as the documented SQL procedure does on hosted
 * projects (docs/DEPLOYMENT.md). Uses the local secret key; tests only.
 */
export async function grantStaffRole(
  email: string,
  role: "moderator" | "admin" = "moderator",
) {
  const { error } = await localAdmin()
    .from("staff_roles")
    .insert({ user_id: await userIdOf(email), role });
  if (error) throw error;
}

/** RFC 6238 TOTP (SHA-1, 30 s, 6 digits) for a base32 secret. */
export function totp(secret: string, now = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) {
    const v = alphabet.indexOf(c);
    if (v < 0) continue;
    bits += v.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / 30)));
  const hmac = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3];
  return String(code % 1_000_000).padStart(6, "0");
}
