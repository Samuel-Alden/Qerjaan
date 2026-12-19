import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { isIndonesianTimezone, PILOT_TIMEZONE } from "@/lib/time";
import { formatGigBudget, formatGigSchedule } from "@/modules/gigs/format";
import { gigDoneMessage } from "@/modules/gigs/messages";
import { getMyGigs } from "@/modules/gigs/queries";
import { requireUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.gigs;

export const metadata: Metadata = { title: t.myTitle };

export default function MyGigsPage({
  searchParams,
}: PageProps<"/dashboard/gigs">) {
  return (
    <section className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t.myTitle}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <MyGigs searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function MyGigs({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard/gigs">["searchParams"];
}) {
  await requireUser("/dashboard/gigs");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  if (!profile.is_client_enabled) {
    return <p className="text-muted-foreground">{t.clientOnly}</p>;
  }
  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;
  const { done } = await searchParams;
  const gigs = await getMyGigs();

  return (
    <div className="grid gap-4">
      <FormMessage status="success" message={gigDoneMessage(done)} />
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div>
        <Button asChild>
          <Link href="/dashboard/gigs/new">{t.create}</Link>
        </Button>
      </div>
      {gigs.length === 0 ? (
        <p>{t.empty}</p>
      ) : (
        <ul className="grid gap-3" aria-label={t.myTitle}>
          {gigs.map((g) => (
            <li key={g.id} className="grid gap-1 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link
                  href={`/dashboard/gigs/${g.id}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {g.title}
                </Link>
                <span className="rounded-full border px-2 py-0.5 text-xs">
                  {t.status[g.effectiveStatus]}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                {t.deliveryMode[g.deliveryMode]}
                {g.areaLabel ? ` · ${g.areaLabel}` : ""} · {formatGigBudget(g)}
              </p>
              <p className="text-sm text-muted-foreground">
                {formatGigSchedule(g, tz)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
