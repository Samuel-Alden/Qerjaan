import { getDictionary } from "@/lib/i18n";
import type { SkillSummary } from "../queries";

/** Read-only list of a profile's skills, for public pages. */
export function SkillList({ skills }: { skills: SkillSummary[] }) {
  if (skills.length === 0) return null;
  const t = getDictionary().skills;
  return (
    <section className="grid gap-2" aria-labelledby="profile-skills">
      <h2 id="profile-skills" className="text-lg font-semibold">
        {t.publicTitle}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {skills.map((s) => (
          <li
            key={s.id}
            className="rounded-full border bg-muted px-3 py-1 text-sm"
            title={s.categoryName}
          >
            {s.name}
          </li>
        ))}
      </ul>
    </section>
  );
}
