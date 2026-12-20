import { getDictionary, interpolate } from "@/lib/i18n";
import { formatMonthYear } from "@/lib/time";
import { ReportButton } from "@/modules/reports/components/report-button";
import { formatRatingSummary } from "../format";
import { getProfileReviews, getRatingSummary } from "../queries";

const t = getDictionary().reviews;

/** Summary and visible reviews of a profile in one role (public). */
export async function ProfileReviews({
  profileId,
  role,
  canReport = false,
}: {
  profileId: string;
  role: "worker" | "client";
  /** Signed-in viewers other than the profile owner. */
  canReport?: boolean;
}) {
  const [summary, reviews] = await Promise.all([
    getRatingSummary(profileId, role),
    getProfileReviews(profileId, role),
  ]);
  const heading = role === "worker" ? t.asWorker : t.asClient;
  return (
    <section className="grid gap-2" aria-label={`${t.title}: ${heading}`}>
      <h3 className="font-semibold">
        {t.title} · {heading}
      </h3>
      <p className="text-sm" data-testid={`rating-${role}`}>
        {formatRatingSummary(summary.count, summary.sum)}
      </p>
      {reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.none}</p>
      ) : (
        <ul className="grid gap-2">
          {reviews.map((r, i) => (
            <li key={i} className="grid gap-1 rounded-md border p-3 text-sm">
              <span className="font-medium">
                {"★".repeat(r.rating)}
                {"☆".repeat(5 - r.rating)}{" "}
                <span className="sr-only">
                  {interpolate(t.stars, { n: r.rating })}
                </span>
              </span>
              {r.body ? (
                <span className="whitespace-pre-line">{r.body}</span>
              ) : null}
              <span className="text-xs text-muted-foreground">
                {r.reviewerName ?? t.hiddenName} · {formatMonthYear(r.month)}
              </span>
              {canReport ? (
                <ReportButton targetType="review" targetId={r.id} />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
