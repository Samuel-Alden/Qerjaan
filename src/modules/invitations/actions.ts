"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import { invitationErrorMessage } from "./messages";
import { invitationIdSchema, inviteSchema, respondSchema } from "./schemas";

export type InvitationActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

/** Re-checks the session in every action. */
async function requireProfile() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  return profile;
}

// Generated RPC types cannot express nullable arguments.
const nullable = <T>(v: T | null | undefined) => (v ?? null) as unknown as T;

export async function inviteWorker(
  _prev: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  await requireProfile();
  const parsed = inviteSchema.safeParse({
    gigId: formData.get("gigId"),
    workerProfileId: formData.get("workerProfileId"),
    listingId: formData.get("listingId") || undefined,
    note: formData.get("note") ?? "",
    price: formData.get("price") ?? "",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: invitationErrorMessage(parsed.error.issues[0]?.message),
    };
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_invitation", {
    p_gig_id: d.gigId,
    p_worker_profile_id: d.workerProfileId,
    p_note: nullable<string>(d.note),
    p_proposed_price_idr: nullable<number>(d.price),
    p_listing_id: nullable<string>(d.listingId),
  });
  if (error)
    return { status: "error", message: invitationErrorMessage(error.message) };
  // Null means "not eligible" (one neutral answer for every reason).
  if (!id)
    return {
      status: "error",
      message: invitationErrorMessage("WORKER_NOT_ELIGIBLE"),
    };
  revalidatePath(`/dashboard/gigs/${d.gigId}`);
  revalidatePath(`/dashboard/gigs/${d.gigId}/workers`);
  return { status: "success", message: getDictionary().invitations.sent };
}

export async function withdrawInvitation(
  _prev: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  await requireProfile();
  const id = invitationIdSchema.safeParse(formData.get("invitationId"));
  const gigId = invitationIdSchema.safeParse(formData.get("gigId"));
  if (!id.success || !gigId.success)
    return { status: "error", message: invitationErrorMessage(null) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_invitation", {
    p_invitation_id: id.data,
  });
  if (error)
    return { status: "error", message: invitationErrorMessage(error.message) };
  revalidatePath(`/dashboard/gigs/${gigId.data}`);
  return { status: "success", message: getDictionary().invitations.withdrawn };
}

/** Either party releases an accepted invitation before terms exist. */
export async function releaseInvitation(
  _prev: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  await requireProfile();
  const id = invitationIdSchema.safeParse(formData.get("invitationId"));
  if (!id.success)
    return { status: "error", message: invitationErrorMessage(null) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("release_invitation", {
    p_invitation_id: id.data,
  });
  if (error)
    return { status: "error", message: invitationErrorMessage(error.message) };
  revalidatePath("/dashboard/invitations");
  revalidatePath(`/dashboard/invitations/${id.data}`);
  revalidatePath("/dashboard/gigs", "layout");
  return { status: "success", message: getDictionary().invitations.released };
}

export async function respondToInvitation(
  _prev: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  await requireProfile();
  const parsed = respondSchema.safeParse({
    invitationId: formData.get("invitationId"),
    accept: formData.get("accept"),
    reason: formData.get("reason") || undefined,
  });
  if (!parsed.success)
    return { status: "error", message: invitationErrorMessage(null) };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_invitation", {
    p_invitation_id: d.invitationId,
    p_accept: d.accept,
    p_decline_reason: nullable(d.reason),
  });
  if (error)
    return { status: "error", message: invitationErrorMessage(error.message) };
  revalidatePath("/dashboard/invitations");
  revalidatePath(`/dashboard/invitations/${d.invitationId}`);
  // The page re-renders without the form; it shows the outcome from `done`.
  redirect(
    `/dashboard/invitations/${d.invitationId}?done=${d.accept ? "accepted" : "declined"}`,
  );
}
