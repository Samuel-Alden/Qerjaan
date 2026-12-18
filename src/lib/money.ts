import { z } from "zod";

/**
 * Money is stored and handled as whole rupiah integers (ADR-10).
 * Never use floating-point arithmetic for currency.
 */
export const idrAmountSchema = z
  .number()
  .int({ message: "Jumlah harus berupa bilangan bulat rupiah." })
  .nonnegative({ message: "Jumlah tidak boleh negatif." })
  .max(Number.MAX_SAFE_INTEGER, { message: "Jumlah terlalu besar." });

export type IdrAmount = z.infer<typeof idrAmountSchema>;

const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formats a whole-rupiah amount for display, e.g. 150000 → "Rp 150.000".
 * Throws on non-integer or unsafe values instead of silently rounding.
 */
export function formatIdr(amount: number | bigint): string {
  if (typeof amount === "bigint") {
    if (amount < 0n) throw new RangeError("IDR amount must not be negative.");
    return idrFormatter.format(amount);
  }
  const parsed = idrAmountSchema.safeParse(amount);
  if (!parsed.success) {
    throw new RangeError(
      `Invalid IDR amount: ${String(amount)}. Expected a non-negative safe integer.`,
    );
  }
  return idrFormatter.format(parsed.data);
}
