"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isIndonesianTimezone, PILOT_TIMEZONE } from "@/lib/time";
import { getCurrentUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import { getDictionary } from "@/lib/i18n";
import { agreementErrorMessage } from "./messages";
import {
  confirmTermsSchema,
  engagementIdSchema,
  termsFormSchema,
  transitionSchema,
} from "./schemas";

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

export type LifecycleState = { status: "idle" | "error"; message?: string };

function lifecycleError(code: string | null | undefined): string {
  const dict = getDictionary();
  const e = dict.engagements.errors;
  switch (code) {
    case "INVALID_TRANSITION":
      return e.invalidTransition;
    case "INVALID_CANCEL_REASON":
      return e.invalidReason;
    case "INVALID_NOTE":
      return e.invalidNote;
    case "ENGAGEMENT_NOT_FOUND":
    case "GIG_NOT_FOUND":
      return e.notFound;
    case "GIG_EXPIRED":
      return e.gigExpired;
    case "GIG_LIMIT_REACHED":
      return e.gigLimit;
    case "RATE_LIMITED":
      return e.rateLimited;
    case "PROFILE_NOT_ACTIVE":
      return dict.profiles.errors.suspended;
    default:
      return dict.auth.errors.generic;
  }
}

export async function transitionEngagement(
  _prev: LifecycleState,
  formData: FormData,
): Promise<LifecycleState> {
  await requireProfile();
  const parsed = transitionSchema.safeParse({
    engagementId: formData.get("engagementId"),
    action: formData.get("action"),
    reason: formData.get("reason") || undefined,
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: lifecycleError(
        parsed.error.issues[0]?.path[0] === "reason"
          ? "INVALID_CANCEL_REASON"
          : parsed.error.issues[0]?.path[0] === "note"
            ? "INVALID_NOTE"
            : null,
      ),
    };
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { data: status, error } = await supabase.rpc("transition_engagement", {
    p_engagement_id: d.engagementId,
    p_action: d.action,
    p_cancel_reason: nullable(
      d.action === "cancel" ? (d.reason ?? null) : null,
    ) as string,
    p_cancel_note: nullable(d.action === "cancel" ? d.note : null) as string,
  });
  if (error || !status)
    return { status: "error", message: lifecycleError(error?.message) };
  revalidatePath("/dashboard/engagements");
  redirect(`/dashboard/engagements/${d.engagementId}?done=${status}`);
}

export async function resolveCancelledGig(
  _prev: LifecycleState,
  formData: FormData,
): Promise<LifecycleState> {
  await requireProfile();
  const engagementId = engagementIdSchema.safeParse(
    formData.get("engagementId"),
  );
  const gigId = engagementIdSchema.safeParse(formData.get("gigId"));
  const reopen = formData.get("reopen");
  if (
    !engagementId.success ||
    !gigId.success ||
    (reopen !== "yes" && reopen !== "no")
  ) {
    return { status: "error", message: lifecycleError(null) };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("resolve_cancelled_gig", {
    p_gig_id: gigId.data,
    p_reopen: reopen === "yes",
  });
  if (error) return { status: "error", message: lifecycleError(error.message) };
  revalidatePath(`/dashboard/gigs/${gigId.data}`);
  redirect(
    `/dashboard/engagements/${engagementId.data}?done=${reopen === "yes" ? "reopened" : "closed"}`,
  );
}
