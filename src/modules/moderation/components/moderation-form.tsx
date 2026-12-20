"use client";

import { useActionState, useId } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { REPORT_CATEGORIES } from "@/modules/reports/schemas";
import { moderate, type ModerateState } from "../actions";

const dict = getDictionary();
const t = dict.moderation;
const initial: ModerateState = { status: "idle" };

const fieldClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs";

/** One moderator action: hidden fields, a required reason, maybe a category. */
export function ModerationForm({
  op,
  fields,
  label,
  category,
  destructive = false,
}: {
  op:
    "status" | "note" | "hide" | "unhide" | "suspend" | "reinstate" | "resolve";
  fields: Record<string, string>;
  label: string;
  /** Show a policy category select, preselected with this value. */
  category?: string;
  destructive?: boolean;
}) {
  const [state, action, pending] = useActionState(moderate, initial);
  const id = useId();
  return (
    <form action={action} className="grid gap-2 rounded-lg border p-3">
      <input type="hidden" name="op" value={op} />
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {category ? (
        <>
          <label htmlFor={`${id}-category`} className="text-sm font-medium">
            {t.actions.category}
          </label>
          <select
            id={`${id}-category`}
            name="category"
            defaultValue={category}
            className={fieldClass}
          >
            {REPORT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {dict.reports.categories[c]}
              </option>
            ))}
          </select>
        </>
      ) : null}
      <label htmlFor={`${id}-reason`} className="text-sm font-medium">
        {t.actions.reason}
      </label>
      <textarea
        id={`${id}-reason`}
        name="reason"
        rows={2}
        maxLength={2000}
        required
        className={fieldClass}
      />
      <FormMessage status={state.status} message={state.message} />
      <div>
        <Button
          type="submit"
          variant={destructive ? "destructive" : "outline"}
          disabled={pending}
        >
          {label}
        </Button>
      </div>
    </form>
  );
}
