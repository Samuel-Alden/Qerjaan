"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import { profileIdSchema } from "@/modules/profiles/schemas";
import { safetyErrorMessage } from "./messages";

export type SafetyActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

async function requireActor(next: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
}

function revalidate(profileId: string) {
  revalidatePath("/dashboard/blocks");
  revalidatePath(`/profiles/${profileId}`);
  revalidatePath("/listings");
}

/** Block a profile (from its public page); lands on the blocked-users list. */
export async function blockProfile(
  _prev: SafetyActionState,
  formData: FormData,
): Promise<SafetyActionState> {
  const id = profileIdSchema.safeParse(formData.get("profileId"));
  await requireActor(id.success ? `/profiles/${id.data}` : "/dashboard");
  if (!id.success)
    return { status: "error", message: safetyErrorMessage(null) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("block_profile", {
    p_profile_id: id.data,
  });
  if (error)
    return { status: "error", message: safetyErrorMessage(error.message) };

  revalidate(id.data);
  // The blocked profile is now hidden from the blocker, so leave its page.
  redirect("/dashboard/blocks?done=blocked");
}

/** Unblock a profile from the blocked-users list. */
export async function unblockProfile(
  _prev: SafetyActionState,
  formData: FormData,
): Promise<SafetyActionState> {
  await requireActor("/dashboard/blocks");
  const id = profileIdSchema.safeParse(formData.get("profileId"));
  if (!id.success)
    return { status: "error", message: safetyErrorMessage(null) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("unblock_profile", {
    p_profile_id: id.data,
  });
  if (error)
    return { status: "error", message: safetyErrorMessage(error.message) };

  revalidate(id.data);
  // The row disappears from the list, so the confirmation goes in the URL.
  redirect("/dashboard/blocks?done=unblocked");
}
