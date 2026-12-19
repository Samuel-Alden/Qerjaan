import { describe, expect, it } from "vitest";
import { getDictionary } from "@/lib/i18n";
import { formatGigBudget, formatGigSchedule } from "./format";

const t = getDictionary().gigs;

describe("formatGigBudget", () => {
  it("formats each budget type in whole rupiah", () => {
    expect(
      formatGigBudget({
        budgetType: "fixed",
        budgetMinIdr: 150000,
        budgetMaxIdr: 150000,
      }),
    ).toMatch(/^Rp\s?150\.000$/);
    expect(
      formatGigBudget({
        budgetType: "range",
        budgetMinIdr: 50000,
        budgetMaxIdr: 150000,
      }),
    ).toMatch(/^Rp\s?50\.000 – Rp\s?150\.000$/);
    expect(
      formatGigBudget({
        budgetType: "negotiable",
        budgetMinIdr: null,
        budgetMaxIdr: null,
      }),
    ).toBe(t.budgetType.negotiable);
  });
});

describe("formatGigSchedule", () => {
  const none = { startsAt: null, endsAt: null, deadlineAt: null };
  it("formats in the viewer's timezone", () => {
    const text = formatGigSchedule(
      {
        ...none,
        scheduleType: "deadline",
        deadlineAt: "2026-12-24T09:00:00.000Z",
      },
      "Asia/Makassar",
    );
    expect(text).toMatch(/17[.:]00/);
    expect(text).toContain("WITA");
  });
  it("names flexible schedules", () => {
    expect(
      formatGigSchedule({ ...none, scheduleType: "flexible" }, "Asia/Makassar"),
    ).toBe(t.scheduleType.flexible);
  });
});
