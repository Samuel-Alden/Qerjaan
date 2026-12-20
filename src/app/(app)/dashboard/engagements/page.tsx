import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import {
  formatDateTime,
  isIndonesianTimezone,
  PILOT_TIMEZONE,
} from "@/lib/time";
import { formatAgreedPrice } from "@/modules/engagements/format";
import { getMyEngagements } from "@/modules/engagements/queries";
import { requireUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.engagements;

export const metadata: Metadata = { title: t.listTitle };

export default function EngagementsPage() {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link href="/dashboard" className="text-sm underline underline-offset-4">
        {dict.dashboard.title}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t.listTitle}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <List />
      </Suspense>
    </section>
  );
}

async function List() {
  await requireUser("/dashboard/engagements");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;
  const items = await getMyEngagements();
  if (items.length === 0) return <p>{t.empty}</p>;
  return (
    <ul className="grid gap-3" aria-label={t.listTitle}>
      {items.map((e) => (
        <li key={e.id} className="grid gap-1 rounded-lg border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/engagements/${e.id}`}
              className="font-medium underline-offset-4 hover:underline"
            >
              {e.gigTitle}
            </Link>
            <span className="rounded-full border px-2 py-0.5 text-xs">
              {t.status[e.status]}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {e.myRole === "client" ? t.asClient : t.asWorker} ·{" "}
            {interpolate(t.with, {
              name: e.otherName ?? dict.invitations.unavailableName,
            })}
          </p>
          <p className="text-sm">
            {formatAgreedPrice(e.priceType, e.priceIdr, e.estimatedHours)} ·{" "}
            {formatDateTime(e.dueAt, tz)}
          </p>
        </li>
      ))}
    </ul>
  );
}
