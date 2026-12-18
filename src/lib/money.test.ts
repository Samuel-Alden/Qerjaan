import { describe, expect, it } from "vitest";
import { formatIdr, idrAmountSchema } from "./money";

// Intl inserts a non-breaking space between "Rp" and the number.
const normalize = (s: string) => s.replace(/\u00a0/g, " ");

describe("formatIdr", () => {
  it("formats whole rupiah with Indonesian thousand separators", () => {
    expect(normalize(formatIdr(150000))).toBe("Rp 150.000");
    expect(normalize(formatIdr(0))).toBe("Rp 0");
    expect(normalize(formatIdr(1_250_000_000))).toBe("Rp 1.250.000.000");
  });

  it("formats bigint amounts beyond the safe integer range exactly", () => {
    expect(normalize(formatIdr(9_007_199_254_740_993n))).toBe(
      "Rp 9.007.199.254.740.993",
    );
  });

  it("rejects non-integer amounts instead of rounding", () => {
    expect(() => formatIdr(1500.5)).toThrow(RangeError);
  });

  it("rejects negative, unsafe, and non-finite amounts", () => {
    expect(() => formatIdr(-1)).toThrow(RangeError);
    expect(() => formatIdr(-1n)).toThrow(RangeError);
    expect(() => formatIdr(Number.MAX_SAFE_INTEGER + 2)).toThrow(RangeError);
    expect(() => formatIdr(Number.NaN)).toThrow(RangeError);
    expect(() => formatIdr(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("idrAmountSchema", () => {
  it("accepts non-negative safe integers", () => {
    expect(idrAmountSchema.safeParse(50000).success).toBe(true);
  });

  it("rejects decimals and strings", () => {
    expect(idrAmountSchema.safeParse(0.1).success).toBe(false);
    expect(idrAmountSchema.safeParse("50000").success).toBe(false);
  });
});
