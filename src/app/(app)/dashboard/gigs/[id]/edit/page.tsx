import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n";
import { isIndonesianTimezone, PILOT_TIMEZONE } from "@/lib/time";
import { requireUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import { GigForm } from "@/modules/gigs/components/gig-form";
import { gigErrorFromUrl } from "@/modules/gigs/messages";
import { getMyGig } from "@/modules/gigs/queries";
import { gigIdSchema } from "@/modules/gigs/schemas";
import { getCategoriesWithSkills } from "@/modules/listings/queries";
import { getServiceAreas } from "@/modules/workers/queries";

const dict = getDictionary();
const t = dict.gigs;

export const metadata: Metadata = { title: t.editTitle };

export default function EditGigPage({
  params,
  searchParams,
}: PageProps<"/dashboard/gigs/[id]/edit">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link
        href="/dashboard/gigs"
        className="text-sm underline underline-offset-4"
      >
        {t.actions.back}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t.editTitle}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <EditGig params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function EditGig({
  params,
  searchParams,
}: {
  params: PageProps<"/dashboard/gigs/[id]/edit">["params"];
  searchParams: PageProps<"/dashboard/gigs/[id]/edit">["searchParams"];
}) {
  const { id } = await params;
  await requireUser(`/dashboard/gigs/${encodeURIComponent(id)}/edit`);
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");

  const parsedId = gigIdSchema.safeParse(id);
  if (!parsedId.success) notFound();
  const gig = await getMyGig(parsedId.data);
  // Only the owner edits, and only drafts and open gigs that have not expired.
  if (
    !gig ||
    (gig.effectiveStatus !== "draft" && gig.effectiveStatus !== "open")
  ) {
    notFound();
  }

  const query = await searchParams;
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
      gig={gig}
      errorMessage={gigErrorFromUrl(
        typeof query.error === "string" ? query.error : null,
      )}
    />
  );
}
