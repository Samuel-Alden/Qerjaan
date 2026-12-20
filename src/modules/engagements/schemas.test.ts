import { describe, expect, it } from "vitest";
import { formatAgreedPrice } from "./format";
import { termsFormSchema } from "./schemas";

const base = {
  invitationId: "55555555-5555-4555-8555-555555555555",
  scope: "Memperbaiki keran dapur yang bocor dan memeriksa pipa.",
  deliverables: "",
  priceType: "fixed",
  price: "120.000",
  hours: "",
  dueAt: "2027-01-10T17:00",
  payment: "Tunai setelah selesai",
};

describe("termsFormSchema", () => {
  const schema = termsFormSchema("Asia/Makassar");

  it("parses fixed terms and converts the due time from WITA to UTC", () => {
    expect(schema.parse(base)).toEqual({
      invitationId: base.invitationId,
      scope: base.scope,
      deliverables: null,
      priceType: "fixed",
      priceIdr: 120_000,
      estimatedHours: null,
      dueAt: "2027-01-10T09:00:00.000Z",
      payment: "Tunai setelah selesai",
    });
  });

  it("needs hours for hourly terms and caps the estimated total", () => {
    expect(
      schema.parse({ ...base, priceType: "hourly", price: "50000", hours: "3" })
        .estimatedHours,
    ).toBe(3);
    expect(
      schema.safeParse({ ...base, priceType: "hourly", hours: "" }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        ...base,
        priceType: "hourly",
        price: "1000000",
        hours: "200",
      }).success,
    ).toBe(false);
  });

  it("rejects a short scope, bad prices and bad dates", () => {
    expect(schema.safeParse({ ...base, scope: "Pendek" }).success).toBe(false);
    expect(schema.safeParse({ ...base, price: "500" }).success).toBe(false);
    expect(schema.safeParse({ ...base, dueAt: "besok" }).success).toBe(false);
  });
});

describe("formatAgreedPrice", () => {
  it("formats fixed and hourly prices in whole rupiah", () => {
    expect(formatAgreedPrice("fixed", 120_000, null)).toMatch(/120\.000/);
    const hourly = formatAgreedPrice("hourly", 50_000, 3);
    expect(hourly).toMatch(/50\.000/);
    expect(hourly).toMatch(/3 jam/);
    expect(hourly).toMatch(/150\.000/);
  });
});
