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
import { requireUser } from "@/modules/identity/queries";
import { getMyInvitations } from "@/modules/invitations/queries";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.invitations;

export const metadata: Metadata = { title: t.inboxTitle };

export default function InvitationsPage() {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link href="/dashboard" className="text-sm underline underline-offset-4">
        {dict.dashboard.title}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t.inboxTitle}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <Inbox />
      </Suspense>
    </section>
  );
}

async function Inbox() {
  await requireUser("/dashboard/invitations");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;
  const items = await getMyInvitations();
  if (items.length === 0) return <p>{t.inboxEmpty}</p>;
  return (
    <ul className="grid gap-3" aria-label={t.inboxTitle}>
      {items.map((i) => (
        <li key={i.id} className="grid gap-1 rounded-lg border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/invitations/${i.id}`}
              className="font-medium underline-offset-4 hover:underline"
            >
              {i.gigTitle}
            </Link>
            <span className="rounded-full border px-2 py-0.5 text-xs">
              {t.status[i.status]}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {[
              interpolate(t.from, { name: i.clientName }),
              dict.gigs.deliveryMode[i.deliveryMode],
              i.areaLabel,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {i.status === "pending" ? (
            <p className="text-sm">
              {interpolate(t.expiresAt, {
                time: formatDateTime(i.expiresAt, tz),
              })}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
