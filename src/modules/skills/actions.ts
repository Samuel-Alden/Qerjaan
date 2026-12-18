"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import { skillIdsSchema, skillQuerySchema } from "./schemas";

export type SkillSearchResult = {
  id: string;
  name: string;
  categoryName: string;
  matchedAlias: string | null;
};

/** Search for the skill picker. Signed-in users only (RLS decides usability). */
export async function searchSkills(
  query: string,
): Promise<SkillSearchResult[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const parsed = skillQuerySchema.safeParse(query);
  if (!parsed.success) return [];

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_skills", {
    p_query: parsed.data,
    p_limit: 8,
  });
  if (error) return [];
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name_id,
    categoryName: r.category_name_id,
    matchedAlias: r.matched_alias,
  }));
}

export type SkillsFormState = {
  status: "idle" | "error" | "success";
  message?: string;
};

export async function saveMySkills(
  _prev: SkillsFormState,
  formData: FormData,
): Promise<SkillsFormState> {
  const t = getDictionary().skills;
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard");

  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  if (profile.status !== "active") {
    return {
      status: "error",
      message: getDictionary().profiles.errors.suspended,
    };
  }
  if (!profile.is_worker_enabled) {
    return { status: "error", message: t.errors.workerNotEnabled };
  }

  const ids = formData.getAll("skillIds").filter((v) => typeof v === "string");
  const parsed = skillIdsSchema.safeParse(ids);
  if (!parsed.success) {
    // Only the picker posts here, so a malformed id means a stale page.
    const tooMany = parsed.error.issues.some((i) => i.code === "too_big");
    return {
      status: "error",
      message: tooMany ? t.errors.tooMany : t.errors.notAvailable,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_skills", {
    p_skill_ids: parsed.data,
  });
  if (error) {
    const message =
      error.message === "TOO_MANY_SKILLS"
        ? t.errors.tooMany
        : error.message === "SKILL_NOT_AVAILABLE"
          ? t.errors.notAvailable
          : error.message === "WORKER_NOT_ENABLED"
            ? t.errors.workerNotEnabled
            : error.message === "PROFILE_NOT_ACTIVE"
              ? getDictionary().profiles.errors.suspended
              : getDictionary().auth.errors.generic;
    return { status: "error", message };
  }

  revalidatePath("/dashboard");
  revalidatePath(`/profiles/${profile.id}`);
  return { status: "success", message: t.saved };
}
