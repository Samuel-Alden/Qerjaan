import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Marks a session that was just opened from a password-reset link (M20).
 * Supabase records it as an email-code ("otp") sign-in, the same as
 * confirming an email, so the token alone cannot tell them apart. This
 * http-only cookie, signed with the server secret and valid for 15 minutes,
 * is what lets the user set a new password without the old one.
 */
const NAME = "qj_recovery";
const TTL_SECONDS = 15 * 60;

function sign(payload: string): string {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is required");
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export async function setRecoveryMarker(userId: string): Promise<void> {
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  const payload = `${userId}.${exp}`;
  (await cookies()).set(NAME, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/account",
    maxAge: TTL_SECONDS,
  });
}

export async function hasRecoveryMarker(userId: string): Promise<boolean> {
  const value = (await cookies()).get(NAME)?.value;
  if (!value) return false;
  const [id, exp, mac] = value.split(".");
  if (!id || !exp || !mac || id !== userId) return false;
  if (Number(exp) < Date.now() / 1000) return false;
  const expected = Buffer.from(sign(`${id}.${exp}`));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function clearRecoveryMarker(): Promise<void> {
  (await cookies()).delete({ name: NAME, path: "/account" });
}
