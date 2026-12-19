"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { formatDateRange } from "@/lib/time";
import {
  addUnavailability,
  removeUnavailability,
  type WorkerFormState,
} from "../actions";
import type { UnavailableRange } from "../queries";

const t = getDictionary().unavailability;
const initial: WorkerFormState = { status: "idle" };

/** Private unavailable date ranges (M10). */
export function UnavailabilityForm({
  ranges,
  today,
  maxDate,
}: {
  ranges: UnavailableRange[];
  /** The worker's local date and the latest allowed end (YYYY-MM-DD). */
  today: string;
  maxDate: string;
}) {
  const [addState, add, adding] = useActionState(addUnavailability, initial);
  const [removeState, remove, removing] = useActionState(
    removeUnavailability,
    initial,
  );
  const state = removeState.message ? removeState : addState;

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <FormMessage status={state.status} message={state.message} />
      {ranges.length === 0 ? (
        <p className="text-sm">{t.empty}</p>
      ) : (
        <ul className="grid gap-2" aria-label={t.title}>
          {ranges.map((r) => {
            const label = formatDateRange(r.startsOn, r.endsOn);
            return (
              <li
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-md border px-3 py-2"
              >
                <span>{label}</span>
                <form action={remove}>
                  <input type="hidden" name="id" value={r.id} />
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    disabled={removing}
                    aria-label={interpolate(t.removeLabel, { range: label })}
                  >
                    {t.remove}
                  </Button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
      <form
        action={add}
        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <FormField
          id="startsOn"
          label={t.from}
          type="date"
          required
          min={today}
          max={maxDate}
        />
        <FormField
          id="endsOn"
          label={t.to}
          type="date"
          required
          min={today}
          max={maxDate}
        />
        <Button type="submit" disabled={adding}>
          {t.add}
        </Button>
      </form>
    </div>
  );
}
