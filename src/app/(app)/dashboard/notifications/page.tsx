import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import {
  formatDateTime,
  isIndonesianTimezone,
  PILOT_TIMEZONE,
} from "@/lib/time";
import { requireUser } from "@/modules/identity/queries";
import { markAllNotificationsRead } from "@/modules/notifications/actions";
import { notificationHref } from "@/modules/notifications/links";
import { getMyNotifications } from "@/modules/notifications/queries";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.notifications;

export const metadata: Metadata = { title: t.title };

export default function NotificationsPage() {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link href="/dashboard" className="text-sm underline underline-offset-4">
        {dict.dashboard.title}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <List />
      </Suspense>
    </section>
  );
}

async function List() {
  await requireUser("/dashboard/notifications");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;
  const items = await getMyNotifications();
  if (items.length === 0) return <p>{t.empty}</p>;
  const hasUnread = items.some((n) => !n.isRead);
  return (
    <div className="grid gap-4">
      {hasUnread ? (
        <form action={markAllNotificationsRead}>
          <Button type="submit" variant="outline" size="sm">
            {t.markAll}
          </Button>
        </form>
      ) : null}
      <ul className="grid gap-2" aria-label={t.title}>
        {items.map((n) => (
          <li key={n.id}>
            <Link
              href={notificationHref(n)}
              className={`grid gap-1 rounded-lg border p-3 hover:bg-muted ${
                n.isRead ? "" : "border-primary/40 bg-primary/5"
              }`}
            >
              <span className="text-sm">
                {!n.isRead ? (
                  <span className="mr-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                    {t.unread}
                  </span>
                ) : null}
                {interpolate(t.types[n.type], {
                  name: n.otherName ?? t.someone,
                  title: n.gigTitle,
                })}
              </span>
              <span className="text-xs text-muted-foreground">
                {formatDateTime(n.createdAt, tz)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
