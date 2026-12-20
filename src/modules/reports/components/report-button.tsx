"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { reportContent, type ReportState } from "../actions";
import { REPORT_CATEGORIES } from "../schemas";

const t = getDictionary().reports;
const initial: ReportState = { status: "idle" };

type Target = keyof typeof t.what;

/** "Laporkan" with a small form (MOD-01). The reporter stays anonymous. */
export function ReportButton({
  targetType,
  targetId,
}: {
  targetType: Target;
  targetId: string;
}) {
  const [state, action, pending] = useActionState(reportContent, initial);
  if (state.status === "success") {
    return <FormMessage status="success" message={state.message} />;
  }
  const id = `report-${targetType}-${targetId}`;
  return (
    <details className="text-sm" data-testid={`report-${targetType}`}>
      <summary className="cursor-pointer text-muted-foreground underline underline-offset-4">
        {t.report}
      </summary>
      <form action={action} className="mt-2 grid gap-2 rounded-md border p-3">
        <p className="font-medium">
          {interpolate(t.title, { what: t.what[targetType] })}
        </p>
        <FormMessage status={state.status} message={state.message} />
        <input type="hidden" name="targetType" value={targetType} />
        <input type="hidden" name="targetId" value={targetId} />
        <label htmlFor={`${id}-category`} className="font-medium">
          {t.category}
        </label>
        <select
          id={`${id}-category`}
          name="category"
          required
          defaultValue=""
          className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="" disabled>
            —
          </option>
          {REPORT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t.categories[c]}
            </option>
          ))}
        </select>
        <label htmlFor={`${id}-description`} className="font-medium">
          {t.description}
        </label>
        <textarea
          id={`${id}-description`}
          name="description"
          rows={3}
          maxLength={2000}
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
        />
        <p className="text-muted-foreground">{t.descriptionHint}</p>
        {targetType === "engagement" ? (
          <p className="text-muted-foreground">{t.freezeHint}</p>
        ) : null}
        <div>
          <Button type="submit" size="sm" variant="outline" disabled={pending}>
            {t.send}
          </Button>
        </div>
      </form>
    </details>
  );
}
