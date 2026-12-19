import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n";
import { isIndonesianTimezone, PILOT_TIMEZONE } from "@/lib/time";
import { requireUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import { GigForm } from "@/modules/gigs/components/gig-form";
import { getCategoriesWithSkills } from "@/modules/listings/queries";
import { getServiceAreas } from "@/modules/workers/queries";

const dict = getDictionary();
const t = dict.gigs;

export const metadata: Metadata = { title: t.newTitle };

export default function NewGigPage() {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link
        href="/dashboard/gigs"
        className="text-sm underline underline-offset-4"
      >
        {t.actions.back}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t.newTitle}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <NewGig />
      </Suspense>
    </section>
  );
}

async function NewGig() {
  await requireUser("/dashboard/gigs/new");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  if (!profile.is_client_enabled) notFound();
  const [categories, areas] = await Promise.all([
    getCategoriesWithSkills(),
    getServiceAreas(),
  ]);
  return (
    <GigForm
      categories={categories}
      areas={areas}
      timezone={
        isIndonesianTimezone(profile.timezone)
          ? profile.timezone
          : PILOT_TIMEZONE
      }
    />
  );
}
