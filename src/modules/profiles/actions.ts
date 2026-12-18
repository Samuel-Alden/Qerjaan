"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import type { FieldErrors } from "@/modules/identity/schemas";
import { fieldErrorsFrom } from "@/modules/identity/schemas";
import { getCurrentUser } from "@/modules/identity/queries";
import { onboardingSchema, profileEditSchema } from "./schemas";
import { getMyProfile } from "./queries";

export type ProfileFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: FieldErrors;
  values?: Record<string, string>;
};

const t = getDictionary().profiles;

function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$ACTION"))
      out[key] = value;
  }
  return out;
}

/** Maps database error codes from the onboarding RPC to messages. */
function onboardingErrorMessage(code: string | undefined): string {
  switch (code) {
    case "QJ403":
      return t.errors.emailNotConfirmed;
    case "QJ409":
      return t.errors.alreadyOnboarded;
    case "QJ422":
      return t.errors.ageAttestationRequired;
    default:
      return getDictionary().auth.errors.generic;
  }
}

export async function completeOnboarding(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fonboarding");

  const values = formValues(formData);
  const parsed = onboardingSchema.safeParse(values);
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_onboarding", {
    p_account_type: parsed.data.accountType,
    p_display_name: parsed.data.displayName,
    p_timezone: parsed.data.timezone,
    p_age_attested: true,
    p_is_client_enabled: parsed.data.isClientEnabled,
    p_is_worker_enabled: parsed.data.isWorkerEnabled,
  });

  if (error && error.code !== "QJ409") {
    return {
      status: "error",
      message: onboardingErrorMessage(error.code),
      values,
    };
  }

  // Success, or a double submit that already created the profile.
  redirect("/dashboard");
}

export async function updateProfile(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard");

  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  if (profile.status !== "active") {
    return { status: "error", message: t.errors.suspended };
  }

  const values = formValues(formData);
  const parsed = profileEditSchema.safeParse(values);
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values,
    };
  }

  // RLS limits this to the caller's own active profile; column grants limit
  // which fields can change.
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      bio: parsed.data.bio,
      timezone: parsed.data.timezone,
      is_client_enabled: parsed.data.isClientEnabled,
      is_worker_enabled: parsed.data.isWorkerEnabled,
    })
    .eq("id", profile.id);

  if (error) {
    return {
      status: "error",
      message: getDictionary().auth.errors.generic,
      values,
    };
  }

  revalidatePath(`/profiles/${profile.id}`);
  return { status: "success", message: t.edit.saved };
}
