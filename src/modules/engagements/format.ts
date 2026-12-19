import { getDictionary, interpolate } from "@/lib/i18n";
import { formatIdr } from "@/lib/money";
import type { AgreementPriceType } from "./schemas";

/** "Rp120.000", or "Rp50.000/jam × 3 jam (perkiraan Rp150.000)". */
export function formatAgreedPrice(
  priceType: AgreementPriceType,
  priceIdr: number,
  estimatedHours: number | null,
): string {
  const t = getDictionary().agreements.price;
  if (priceType === "hourly" && estimatedHours) {
    return interpolate(t.hourly, {
      rate: formatIdr(priceIdr),
      hours: estimatedHours,
      total: formatIdr(priceIdr * estimatedHours),
    });
  }
  return interpolate(t.fixed, { amount: formatIdr(priceIdr) });
}
