"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LEGAL_VERSION } from "@/modules/legal/content";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import type { FieldErrors } from "@/modules/identity/schemas";
import { fieldErrorsFrom } from "@/modules/identity/schemas";
import { getCurrentUser } from "@/modules/identity/queries";
import { onboardingSchema, profileEditSchema } from "./schemas";
import { getMyProfile } from "./queries";
import { AVATAR_MAX_INPUT_BYTES, processAvatarImage } from "./avatar-image";
import { deleteAvatarObject, storeAvatarObject } from "./avatar-storage";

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

  // M19: record acceptance of the Terms and Privacy Notice shown on the form.
  // If this fails (e.g. the version just changed), the dashboard asks again.
  await supabase.rpc("accept_legal_terms", { p_version: LEGAL_VERSION });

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

export type AvatarFormState = {
  status: "idle" | "error" | "success";
  message?: string;
};

export async function uploadAvatar(
  _prev: AvatarFormState,
  formData: FormData,
): Promise<AvatarFormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard");

  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  if (profile.status !== "active") {
    return { status: "error", message: t.errors.suspended };
  }

  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: t.avatar.errors.missing };
  }
  if (file.size > AVATAR_MAX_INPUT_BYTES) {
    return { status: "error", message: t.avatar.errors.tooLarge };
  }

  // Only the re-encoded pixels are stored: never the user's original bytes.
  const image = await processAvatarImage(
    new Uint8Array(await file.arrayBuffer()),
  );
  if (!image.ok) {
    const messages = {
      too_large: t.avatar.errors.tooLarge,
      unsupported: t.avatar.errors.unsupported,
      invalid: t.avatar.errors.invalid,
    } as const;
    return { status: "error", message: messages[image.error] };
  }

  // A fresh name for every upload: objects are never overwritten, and the
  // public URL changes, so caches cannot serve the old picture.
  // The folder is the caller's own profile id (from get_my_profile), and only
  // the server can write to the bucket (avatar-storage.ts).
  const path = `${profile.id}/${crypto.randomUUID()}.webp`;
  if (!(await storeAvatarObject(path, image.data))) {
    return { status: "error", message: getDictionary().auth.errors.generic };
  }

  const supabase = await createClient();

  const { data: oldPath, error } = await supabase
    .rpc("set_my_avatar", { p_path: path })
    .then(
      (result) => result,
      () => ({ data: null, error: { code: "NETWORK" } }),
    );
  if (error) {
    await deleteAvatarObject(path);
    return { status: "error", message: getDictionary().auth.errors.generic };
  }
  await deleteAvatarObject(oldPath);

  revalidatePath("/dashboard");
  revalidatePath(`/profiles/${profile.id}`);
  return { status: "success", message: t.avatar.uploaded };
}

export async function removeAvatar(): Promise<AvatarFormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard");

  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  if (profile.status !== "active") {
    return { status: "error", message: t.errors.suspended };
  }

  const supabase = await createClient();
  const { data: oldPath, error } = await supabase.rpc("set_my_avatar", {
    // null clears the avatar; generated RPC types cannot express nullable
    // arguments, so the cast is needed.
    p_path: null as unknown as string,
  });
  if (error) {
    return { status: "error", message: getDictionary().auth.errors.generic };
  }
  await deleteAvatarObject(oldPath);

  revalidatePath("/dashboard");
  revalidatePath(`/profiles/${profile.id}`);
  return { status: "success", message: t.avatar.removed };
}
