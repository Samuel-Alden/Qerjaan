"use client";

import {
  useActionState,
  useEffect,
  useId,
  useState,
  useTransition,
} from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import {
  saveMySkills,
  searchSkills,
  type SkillSearchResult,
  type SkillsFormState,
} from "../actions";
import type { SkillSummary } from "../queries";
import { MAX_SKILLS } from "../schemas";

const t = getDictionary().skills;
const initial: SkillsFormState = { status: "idle" };

export function SkillPicker({
  initialSkills,
}: {
  initialSkills: SkillSummary[];
}) {
  const [state, save, saving] = useActionState(saveMySkills, initial);
  const [selected, setSelected] = useState<SkillSummary[]>(initialSkills);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SkillSearchResult[] | null>(null);
  const [searching, startSearch] = useTransition();
  const resultsId = useId();

  // Debounced search; the newest query wins.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      startSearch(async () => {
        const found = await searchSkills(q);
        if (!cancelled) setResults(found);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  // Results of an earlier query are hidden once the query is too short.
  const shown = query.trim().length >= 2 ? results : null;
  const selectedIds = new Set(selected.map((s) => s.id));
  const full = selected.length >= MAX_SKILLS;

  function add(skill: SkillSearchResult) {
    if (selectedIds.has(skill.id) || full) return;
    setSelected([...selected, skill]);
  }

  function remove(id: string) {
    setSelected(selected.filter((s) => s.id !== id));
  }

  return (
    <form action={save} className="grid gap-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <FormMessage status={state.status} message={state.message} />

      <div className="grid gap-2">
        <label htmlFor="skill-search" className="text-sm font-medium">
          {t.searchLabel}
        </label>
        <input
          id="skill-search"
          type="search"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Enter must not submit the whole form while searching.
            if (e.key === "Enter") e.preventDefault();
          }}
          aria-describedby="skill-search-hint"
          aria-controls={resultsId}
          className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
        <p id="skill-search-hint" className="text-sm text-muted-foreground">
          {t.searchHint}
        </p>
        <div id={resultsId} aria-live="polite" aria-busy={searching}>
          {searching && shown === null && query.trim().length >= 2 ? (
            <p className="text-sm text-muted-foreground">{t.searching}</p>
          ) : null}
          {shown && shown.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.noResults}</p>
          ) : null}
          {shown && shown.length > 0 ? (
            <ul className="grid gap-1" aria-label={t.results}>
              {shown.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => add(r)}
                    disabled={selectedIds.has(r.id) || full}
                    aria-label={interpolate(t.add, { name: r.name })}
                    className="flex w-full flex-wrap items-baseline gap-x-2 rounded-md border px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-50"
                  >
                    <span className="font-medium">{r.name}</span>
                    <span className="text-muted-foreground">
                      {r.categoryName}
                    </span>
                    {r.matchedAlias ? (
                      <span className="text-muted-foreground">
                        ({interpolate(t.synonym, { alias: r.matchedAlias })})
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">
          {t.selected}{" "}
          <span className="font-normal text-muted-foreground">
            ({interpolate(t.count, { count: String(selected.length) })})
          </span>
        </legend>
        {selected.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.none}</p>
        ) : (
          <ul className="flex flex-wrap gap-2" aria-label={t.selected}>
            {selected.map((s) => (
              <li
                key={s.id}
                className="flex items-center gap-1 rounded-full border bg-muted py-1 pr-1 pl-3 text-sm"
              >
                <input type="hidden" name="skillIds" value={s.id} />
                <span>{s.name}</span>
                <button
                  type="button"
                  onClick={() => remove(s.id)}
                  aria-label={interpolate(t.remove, { name: s.name })}
                  className="rounded-full px-2 text-muted-foreground hover:bg-background hover:text-foreground"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <div>
        <Button type="submit" disabled={saving}>
          {t.save}
        </Button>
      </div>
    </form>
  );
}
