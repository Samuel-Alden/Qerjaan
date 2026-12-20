import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n";
import {
  formatDateTime,
  isIndonesianTimezone,
  PILOT_TIMEZONE,
} from "@/lib/time";
import { requireUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import { getMyReports } from "@/modules/reports/queries";

const dict = getDictionary();
const t = dict.reports;

export const metadata: Metadata = { title: t.myTitle };

export default function ReportsPage() {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link href="/dashboard" className="text-sm underline underline-offset-4">
        {dict.dashboard.title}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t.myTitle}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <List />
      </Suspense>
    </section>
  );
}

async function List() {
  await requireUser("/dashboard/reports");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;
  const items = await getMyReports();
  if (items.length === 0) return <p>{t.empty}</p>;
  return (
    <ul className="grid gap-2" aria-label={t.myTitle}>
      {items.map((r) => (
        <li key={r.id} className="grid gap-1 rounded-lg border p-3 text-sm">
          <span className="font-medium">
            {t.what[r.targetType as keyof typeof t.what] ?? r.targetType} ·{" "}
            {t.categories[r.category as keyof typeof t.categories] ??
              r.category}
          </span>
          <span>{t.status[r.status]}</span>
          <span className="text-xs text-muted-foreground">
            {formatDateTime(r.createdAt, tz)}
          </span>
        </li>
      ))}
    </ul>
  );
}
