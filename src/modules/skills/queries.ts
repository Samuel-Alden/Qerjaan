import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type SkillSummary = {
  id: string;
  name: string;
  categoryName: string;
};

type Row = {
  skill_id: string;
  skills: {
    name_id: string;
    sort_order: number;
    categories: { name_id: string; sort_order: number } | null;
  } | null;
};

function toSummaries(rows: Row[] | null): SkillSummary[] {
  return (rows ?? [])
    .flatMap((r) =>
      // RLS hides skills that are no longer usable: drop those rows.
      r.skills?.categories
        ? [
            {
              id: r.skill_id,
              name: r.skills.name_id,
              categoryName: r.skills.categories.name_id,
              order: [r.skills.categories.sort_order, r.skills.sort_order],
            },
          ]
        : [],
    )
    .sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1])
    .map(({ id, name, categoryName }) => ({ id, name, categoryName }));
}

const SELECT =
  "skill_id, skills(name_id, sort_order, categories(name_id, sort_order))";

/**
 * Usable skills listed by a profile. RLS returns rows only for active,
 * worker-enabled profiles (or the owner's own rows).
 */
export async function getProfileSkills(
  profileId: string,
): Promise<SkillSummary[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profile_skills")
    .select(SELECT)
    .eq("profile_id", profileId);
  if (error) throw new Error(`profile_skills failed: ${error.code}`);
  return toSummaries(data as Row[] | null);
}
