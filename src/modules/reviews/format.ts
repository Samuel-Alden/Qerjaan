import { getDictionary, interpolate } from "@/lib/i18n";

/** Visible reviews before an average is shown (mirrors app_config review_min_count). */
export const MIN_REVIEWS_FOR_AVERAGE = 3;

/** "4,6 dari 5 · 12 ulasan", or "Baru · 2 ulasan" below the threshold. */
export function formatRatingSummary(count: number, sum: number): string {
  const t = getDictionary().reviews;
  if (count < MIN_REVIEWS_FOR_AVERAGE) {
    return count === 0
      ? t.newProfile
      : `${t.newProfile} · ${interpolate(t.count, { count })}`;
  }
  // Display only (not money): one decimal, Indonesian comma.
  const avg = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.floor((sum * 10) / count) / 10);
  return interpolate(t.summary, { avg, count });
}
