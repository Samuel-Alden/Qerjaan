import { getDictionary, interpolate } from "@/lib/i18n";
import { formatIdr } from "@/lib/money";
import { formatDateTime, type IndonesianTimezone } from "@/lib/time";
import type { GigSummary } from "./queries";

const t = getDictionary().gigs;

/** "Rp150.000", "Rp50.000 – Rp150.000" or "Bisa dinegosiasikan". */
export function formatGigBudget(
  g: Pick<GigSummary, "budgetType" | "budgetMinIdr" | "budgetMaxIdr">,
): string {
  if (g.budgetType === "negotiable" || g.budgetMinIdr === null)
    return t.budgetType.negotiable;
  if (g.budgetType === "fixed" || g.budgetMaxIdr === null)
    return formatIdr(g.budgetMinIdr);
  return `${formatIdr(g.budgetMinIdr)} – ${formatIdr(g.budgetMaxIdr)}`;
}

/** The schedule in the viewer's timezone. */
export function formatGigSchedule(
  g: Pick<GigSummary, "scheduleType" | "startsAt" | "endsAt" | "deadlineAt">,
  tz: IndonesianTimezone,
): string {
  const d = t.detail;
  switch (g.scheduleType) {
    case "at":
      return g.startsAt ? formatDateTime(g.startsAt, tz) : d.noDate;
    case "window":
      return g.startsAt && g.endsAt
        ? interpolate(d.window, {
            start: formatDateTime(g.startsAt, tz),
            end: formatDateTime(g.endsAt, tz),
          })
        : d.noDate;
    case "deadline":
      return g.deadlineAt
        ? interpolate(d.deadline, { date: formatDateTime(g.deadlineAt, tz) })
        : d.noDate;
    default:
      return t.scheduleType.flexible;
  }
}
