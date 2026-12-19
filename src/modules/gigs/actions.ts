"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { isIndonesianTimezone, PILOT_TIMEZONE } from "@/lib/time";
import { getCurrentUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import { knownInviteErrorCode } from "@/modules/invitations/messages";
import { gigErrorMessage, knownGigErrorCode } from "./messages";
import { cancelReasonSchema, gigFormSchema, gigIdSchema } from "./schemas";

const idSchema = gigIdSchema;

export type GigFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string | string[]>;
};

export type GigActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

type ErrorKey = keyof ReturnType<typeof getDictionary>["gigs"]["errors"];

/** The signed-in client's profile; re-checked in every action. */
async function requireClient() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard%2Fgigs");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  return profile;
}

function revalidate(gigId?: string) {
  revalidatePath("/dashboard/gigs");
  if (gigId) revalidatePath(`/dashboard/gigs/${gigId}`);
}

/** Create or update a gig; `intent=publish` also opens it. */
export async function saveGig(
  _prev: GigFormState,
  formData: FormData,
): Promise<GigFormState> {
  const profile = await requireClient();
  const t = getDictionary().gigs;
  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;

  const values: Record<string, string | string[]> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v !== "string" || k.startsWith("$ACTION")) continue;
    if (k === "skillIds")
      values.skillIds = [...((values.skillIds as string[]) ?? []), v];
    else values[k] = v;
  }
  const str = (k: string) =>
    typeof values[k] === "string" ? (values[k] as string) : undefined;

  const parsed = gigFormSchema(tz).safeParse({
    gigId: str("gigId") || undefined,
    categoryId: str("categoryId"),
    title: str("title") ?? "",
    description: str("description") ?? "",
    deliverables: str("deliverables"),
    deliveryMode: str("deliveryMode"),
    budgetType: str("budgetType"),
    budgetAmount: str("budgetAmount"),
    budgetMin: str("budgetMin"),
    budgetMax: str("budgetMax"),
    budgetStrict: str("budgetStrict"),
    scheduleType: str("scheduleType"),
    startsAt: str("startsAt"),
    endsAt: str("endsAt"),
    deadlineAt: str("deadlineAt"),
    areaId: str("areaId"),
    radiusKm: str("radiusKm"),
    address: str("address"),
    skillIds: values.skillIds ?? [],
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      fieldErrors[field] ??=
        t.errors[issue.message as ErrorKey] ??
        getDictionary().auth.errors.generic;
    }
    return { status: "error", fieldErrors, values };
  }
  const d = parsed.data;

  // Generated RPC types cannot express nullable arguments.
  const nullable = <T>(v: T | null) => v as unknown as T;
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("save_gig", {
    p_gig_id: nullable(d.gigId ?? null) as string,
    p_category_id: d.categoryId,
    p_title: d.title,
    p_description: d.description,
    p_deliverables: nullable(d.deliverables) as string,
    p_delivery_mode: d.deliveryMode,
    p_budget_type: d.budgetType,
    p_budget_min_idr: nullable(d.budgetMin) as number,
    p_budget_max_idr: nullable(d.budgetMax) as number,
    p_budget_is_strict: d.budgetIsStrict,
    p_schedule_type: d.scheduleType,
    p_starts_at: nullable(d.startsAt) as string,
    p_ends_at: nullable(d.endsAt) as string,
    p_deadline_at: nullable(d.deadlineAt) as string,
    p_area_id: nullable(d.areaId) as string,
    p_search_radius_m: nullable(d.searchRadiusM) as number,
    p_address_text: nullable(d.address) as string,
    p_skill_ids: d.skillIds,
  });
  if (error || !id) {
    return {
      status: "error",
      message: gigErrorMessage(error?.message),
      values,
    };
  }

  let done = d.gigId ? "updated" : "saved";
  if (values.intent === "publish") {
    const { error: publishError } = await supabase.rpc("set_gig_status", {
      p_gig_id: id,
      p_status: "open",
    });
    if (publishError) {
      revalidate(id);
      // Saved, but not opened: explain why on the edit page. Only a known
      // code travels in the URL; the page maps it to a message.
      redirect(
        `/dashboard/gigs/${id}/edit?error=${knownGigErrorCode(publishError.message)}`,
      );
    }
    done = "published";

    // "Undang dengan layanan ini" (OQ-9): invite the listing's worker now.
    // A failure keeps the gig open and explains with a neutral message.
    const listingId = idSchema.safeParse(str("fromListingId"));
    const workerId = idSchema.safeParse(str("inviteWorkerId"));
    if (!d.gigId && listingId.success && workerId.success) {
      const { data: invitationId, error: inviteError } = await supabase.rpc(
        "create_invitation",
        {
          p_gig_id: id,
          p_worker_profile_id: workerId.data,
          p_listing_id: listingId.data,
        },
      );
      revalidate(id);
      const inviteCode = inviteError
        ? knownInviteErrorCode(inviteError.message)
        : invitationId
          ? null
          : "WORKER_NOT_ELIGIBLE";
      redirect(
        inviteCode
          ? `/dashboard/gigs/${id}?done=published&invite=${inviteCode}`
          : `/dashboard/gigs/${id}?done=publishedInvited`,
      );
    }
  }

  revalidate(id);
  redirect(`/dashboard/gigs/${id}?done=${done}`);
}

/** Open a draft, or cancel an open gig (with an optional reason). */
export async function changeGigStatus(
  _prev: GigActionState,
  formData: FormData,
): Promise<GigActionState> {
  await requireClient();
  const id = gigIdSchema.safeParse(formData.get("gigId"));
  const status = formData.get("status");
  const reason = cancelReasonSchema.safeParse(
    formData.get("cancelReason") || undefined,
  );
  if (
    !id.success ||
    (status !== "open" && status !== "cancelled") ||
    !reason.success
  ) {
    return { status: "error", message: gigErrorMessage(null) };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_gig_status", {
    p_gig_id: id.data,
    p_status: status,
    p_cancel_reason: (status === "cancelled"
      ? (reason.data ?? null)
      : null) as unknown as string,
  });
  if (error)
    return { status: "error", message: gigErrorMessage(error.message) };

  revalidate(id.data);
  const m = getDictionary().gigs.messages;
  return {
    status: "success",
    message: status === "open" ? m.published : m.cancelled,
  };
}

export async function deleteGigDraft(
  _prev: GigActionState,
  formData: FormData,
): Promise<GigActionState> {
  await requireClient();
  const id = gigIdSchema.safeParse(formData.get("gigId"));
  if (!id.success) return { status: "error", message: gigErrorMessage(null) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_gig_draft", {
    p_gig_id: id.data,
  });
  if (error)
    return { status: "error", message: gigErrorMessage(error.message) };

  revalidate();
  redirect("/dashboard/gigs?done=deleted");
}
