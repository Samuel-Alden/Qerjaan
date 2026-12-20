import { describe, expect, it } from "vitest";
import { formatRatingSummary } from "./format";

describe("formatRatingSummary", () => {
  it("shows Baru below three reviews", () => {
    expect(formatRatingSummary(0, 0)).toBe("Baru");
    expect(formatRatingSummary(2, 10)).toBe("Baru · 2 ulasan");
  });

  it("shows a one-decimal average from three reviews", () => {
    expect(formatRatingSummary(3, 14)).toBe("4,6 dari 5 · 3 ulasan");
    expect(formatRatingSummary(4, 20)).toBe("5,0 dari 5 · 4 ulasan");
  });
});
