import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import { formatDateTime, PILOT_TIMEZONE } from "@/lib/time";
import { StaffGate } from "@/modules/moderation/components/staff-gate";
import { listReports, type ReportStatus } from "@/modules/moderation/queries";

const dict = getDictionary();
const t = dict.moderation;

export const metadata: Metadata = { title: t.title };

const TABS = [
  { key: "open", status: null, label: t.queue.open },
  { key: "actioned", status: "actioned", label: t.queue.actioned },
  { key: "dismissed", status: "dismissed", label: t.queue.dismissed },
] as const;

export default function ModerationPage({
  searchParams,
}: PageProps<"/dashboard/moderation">) {
  return (
    <section className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-10 sm:px-6">
      <Link href="/dashboard" className="text-sm underline underline-offset-4">
        {dict.dashboard.title}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <StaffGate next="/dashboard/moderation">
          <Queue searchParams={searchParams} />
        </StaffGate>
      </Suspense>
    </section>
  );
}

async function Queue({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard/moderation">["searchParams"];
}) {
  const { tab } = await searchParams;
  const current = TABS.find((x) => x.key === tab) ?? TABS[0];
  const items = await listReports(current.status as ReportStatus | null);
  return (
    <div className="grid gap-4">
      <nav className="flex gap-4 text-sm">
        {TABS.map((x) => (
          <Link
            key={x.key}
            href={`/dashboard/moderation?tab=${x.key}`}
            aria-current={x.key === current.key ? "page" : undefined}
            className={
              x.key === current.key
                ? "font-semibold"
                : "underline underline-offset-4"
            }
          >
            {x.label}
          </Link>
        ))}
      </nav>
      {items.length === 0 ? (
        <p>{t.queue.empty}</p>
      ) : (
        <ul className="grid gap-2" aria-label={current.label}>
          {items.map((r) => (
            <li key={r.id}>
              <Link
                href={`/dashboard/moderation/${r.id}`}
                className="grid gap-1 rounded-lg border p-3 text-sm hover:bg-muted"
              >
                <span className="font-medium">
                  {dict.reports.categories[r.category]} ·{" "}
                  {dict.reports.what[r.targetType]}
                  {r.targetDisplayName ? ` · ${r.targetDisplayName}` : ""}
                </span>
                <span className="text-muted-foreground">
                  {dict.reports.status[r.status]}
                  {r.assignedToMe ? ` · ${t.queue.mine}` : ""}
                  {r.openOnTarget > 1
                    ? ` · ${interpolate(t.queue.onTarget, { count: String(r.openOnTarget) })}`
                    : ""}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(r.createdAt, PILOT_TIMEZONE)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
