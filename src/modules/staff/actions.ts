"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/identity/queries";

export type EnrollResult =
  | { ok: true; factorId: string; qrCode: string; secret: string }
  | { ok: false; message: string };

export type VerifyState = {
  status: "idle" | "error" | "success";
  message?: string;
};

/** Only staff set up two-factor here (OQ-22). */
async function requireStaff() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard%2Fsecurity");
  const supabase = await createClient();
  const { data } = await supabase.rpc("am_i_staff");
  if (data !== true) redirect("/dashboard");
  return supabase;
}

/** Starts enrolling an authenticator app (any unfinished attempt is dropped). */
export async function startTotpEnrollment(): Promise<EnrollResult> {
  const supabase = await requireStaff();
  const failed = {
    ok: false as const,
    message: getDictionary().staff.errors.failed,
  };
  const { data: factors } = await supabase.auth.mfa.listFactors();
  // Only staff without a verified authenticator may enrol one here. Adding a
  // second factor would let a stolen password reach two-factor rights
  // (security review); GoTrue also requires aal2 for that.
  if ((factors?.totp ?? []).length > 0) return failed;
  for (const f of factors?.all ?? []) {
    if (f.factor_type === "totp" && f.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `Qerjaan ${new Date().toISOString().slice(0, 10)}`,
  });
  if (error || !data) return failed;
  return {
    ok: true,
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

const verifySchema = z.object({
  factorId: z.uuid(),
  code: z.string().regex(/^\d{6}$/),
});

/** Verifies a code: finishes enrolment and/or raises this session to aal2. */
export async function verifyTotp(
  _prev: VerifyState,
  formData: FormData,
): Promise<VerifyState> {
  const supabase = await requireStaff();
  const t = getDictionary().staff;
  const parsed = verifySchema.safeParse({
    factorId: formData.get("factorId"),
    code: String(formData.get("code") ?? "").replace(/\s/g, ""),
  });
  if (!parsed.success)
    return { status: "error", message: t.errors.invalidCode };
  // Only the caller's verified factor, or (with none verified yet) their own
  // pending enrolment, can be verified.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = (factors?.totp ?? []).map((f) => f.id);
  const allowed =
    verified.length > 0
      ? verified
      : (factors?.all ?? [])
          .filter((f) => f.factor_type === "totp" && f.status === "unverified")
          .map((f) => f.id);
  if (!allowed.includes(parsed.data.factorId))
    return { status: "error", message: t.errors.invalidCode };
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: parsed.data.factorId,
    code: parsed.data.code,
  });
  if (error) return { status: "error", message: t.errors.invalidCode };
  redirect("/dashboard/security?done=verified");
}
