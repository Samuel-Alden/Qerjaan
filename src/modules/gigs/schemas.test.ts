import { describe, expect, it } from "vitest";
import { gigFormSchema, type GigFormValues } from "./schemas";

const CATEGORY = "11111111-1111-4111-8111-111111111111";
const SKILL = "22222222-2222-4222-8222-222222222222";
const AREA = "33333333-3333-4333-8333-333333333333";

const base: GigFormValues = {
  categoryId: CATEGORY,
  title: "Foto produk toko",
  description: "Butuh foto produk untuk katalog online toko kami.",
  deliveryMode: "remote",
  budgetType: "fixed",
  budgetAmount: "150.000",
  scheduleType: "deadline",
  deadlineAt: "2026-12-24T17:00",
  skillIds: [SKILL],
};

const parse = (v: Partial<GigFormValues>) =>
  gigFormSchema("Asia/Makassar").safeParse({ ...base, ...v });
const issues = (v: Partial<GigFormValues>) => {
  const r = parse(v);
  return r.success
    ? {}
    : Object.fromEntries(r.error.issues.map((i) => [i.path[0], i.message]));
};

describe("gigFormSchema", () => {
  it("accepts a remote fixed-budget gig and converts the deadline from WITA", () => {
    const r = parse({});
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.budgetMin).toBe(150000);
    expect(r.data.budgetMax).toBe(150000);
    expect(r.data.deadlineAt).toBe("2026-12-24T09:00:00.000Z");
    expect(r.data.areaId).toBeNull();
  });

  it("validates budgets", () => {
    expect(issues({ budgetAmount: "999" })).toEqual({
      budgetAmount: "invalidBudget",
    });
    expect(issues({ budgetAmount: "12,5" })).toEqual({
      budgetAmount: "invalidBudget",
    });
    expect(
      issues({ budgetType: "range", budgetMin: "200000", budgetMax: "100000" }),
    ).toEqual({ budgetMax: "invalidBudgetRange" });
    const negotiable = parse({ budgetType: "negotiable", budgetStrict: "on" });
    expect(negotiable.success && negotiable.data.budgetIsStrict).toBe(false);
    const strict = parse({ budgetStrict: "on" });
    expect(strict.success && strict.data.budgetIsStrict).toBe(true);
  });

  it("validates schedules", () => {
    expect(issues({ deadlineAt: "" })).toEqual({ deadlineAt: "invalidDate" });
    expect(
      issues({
        scheduleType: "window",
        startsAt: "2026-12-24T10:00",
        endsAt: "2026-12-24T09:00",
      }),
    ).toEqual({ endsAt: "invalidWindow" });
    const flexible = parse({
      scheduleType: "flexible",
      deadlineAt: "2026-12-24T17:00",
    });
    expect(flexible.success && flexible.data.deadlineAt).toBeNull();
  });

  it("handles in-person locations", () => {
    const r = parse({
      deliveryMode: "physical",
      areaId: AREA,
      radiusKm: "10",
      address: "Jl. Contoh No. 1",
    });
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.searchRadiusM).toBe(10000);
    expect(r.data.address).toBe("Jl. Contoh No. 1");
    expect(
      issues({ deliveryMode: "physical", areaId: AREA, radiusKm: "7" }),
    ).toEqual({
      radiusKm: "chooseRadius",
    });
    expect(
      issues({ deliveryMode: "physical", address: "Jl. Tanpa Area" }),
    ).toEqual({
      areaId: "chooseArea",
    });
    // A draft may leave the area empty; publishing then fails in the database.
    expect(parse({ deliveryMode: "physical" }).success).toBe(true);
  });

  it("rejects the characters the database rejects", () => {
    expect(issues({ title: "Foto\u202eproduk toko" })).toEqual({
      title: "invalidTitle",
    });
    expect(
      issues({ description: "Baris satu\nbaris dua yang cukup panjang." }),
    ).toEqual({});
    expect(
      issues({ description: "Teks dengan karakter\u200b tersembunyi." }),
    ).toEqual({ description: "invalidDescription" });
    expect(
      issues({
        deliveryMode: "physical",
        areaId: AREA,
        radiusKm: "5",
        address: "Jl.\nBaru",
      }),
    ).toEqual({ address: "invalidAddress" });
  });

  it("drops location fields from remote gigs", () => {
    const r = parse({ areaId: AREA, radiusKm: "10", address: "Jl. Contoh" });
    expect(
      r.success && [r.data.areaId, r.data.searchRadiusM, r.data.address],
    ).toEqual([null, null, null]);
  });
});
