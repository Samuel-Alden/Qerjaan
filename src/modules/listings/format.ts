import { getDictionary, interpolate } from "@/lib/i18n";
import { formatIdr } from "@/lib/money";
import type { PriceType } from "./schemas";

/** "Rp 150.000", "Mulai Rp 300.000", "Rp 50.000 / jam" or "Harga sesuai permintaan". */
export function formatListingPrice(
  priceType: PriceType,
  priceIdr: number | null,
): string {
  const t = getDictionary().listings.price;
  if (priceType === "quote" || priceIdr === null) return t.quote;
  return interpolate(t[priceType], { amount: formatIdr(priceIdr) });
}
