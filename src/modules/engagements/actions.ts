"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isIndonesianTimezone, PILOT_TIMEZONE } from "@/lib/time";
import { getCurrentUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import { agreementErrorMessage } from "./messages";
import { confirmTermsSchema, termsFormSchema } from "./schemas";

export type TermsFormState = {
  status: "idle" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

async function requireProfile() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  return profile;
}

// Generated RPC types cannot express nullable arguments.
const nullable = <T>(v: T | null) => v as unknown as T;

export async function proposeTerms(
  _prev: TermsFormState,
  formData: FormData,
): Promise<TermsFormState> {
  const profile = await requireProfile();
  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;
  const str = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" ? v : "";
  };
  const parsed = termsFormSchema(tz).safeParse({
    invitationId: str("invitationId"),
    scope: str("scope"),
    deliverables: str("deliverables"),
    priceType: str("priceType"),
    price: str("price"),
    hours: str("hours"),
    dueAt: str("dueAt"),
    payment: str("payment"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      fieldErrors[field] ??= agreementErrorMessage(issue.message);
    }
    return { status: "error", fieldErrors };
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("propose_terms", {
    p_invitation_id: d.invitationId,
    p_scope: d.scope,
    p_deliverables: nullable(d.deliverables) as string,
    p_price_type: d.priceType,
    p_price_idr: d.priceIdr,
    p_estimated_hours: nullable(d.estimatedHours) as number,
    p_due_at: d.dueAt,
    p_payment_arrangement: nullable(d.payment) as string,
  });
  if (error)
    return { status: "error", message: agreementErrorMessage(error.message) };
  revalidatePath(`/dashboard/agreements/${d.invitationId}`);
  redirect(`/dashboard/agreements/${d.invitationId}?done=proposed`);
}

export async function confirmTerms(
  _prev: TermsFormState,
  formData: FormData,
): Promise<TermsFormState> {
  await requireProfile();
  const parsed = confirmTermsSchema.safeParse({
    invitationId: formData.get("invitationId"),
    version: formData.get("version"),
  });
  if (!parsed.success)
    return { status: "error", message: agreementErrorMessage(null) };
  const supabase = await createClient();
  const { data: engagementId, error } = await supabase.rpc("confirm_terms", {
    p_invitation_id: parsed.data.invitationId,
    p_version: parsed.data.version,
  });
  if (error)
    return { status: "error", message: agreementErrorMessage(error.message) };
  revalidatePath(`/dashboard/agreements/${parsed.data.invitationId}`);
  revalidatePath("/dashboard/engagements");
  redirect(
    engagementId
      ? `/dashboard/engagements/${engagementId}?done=created`
      : `/dashboard/agreements/${parsed.data.invitationId}?done=confirmed`,
  );
}
