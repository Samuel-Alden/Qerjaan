import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import { isIndonesianTimezone, PILOT_TIMEZONE } from "@/lib/time";
import { requireUser } from "@/modules/identity/queries";
import { getMyProfile, getPublicProfile } from "@/modules/profiles/queries";
import { GigForm, type GigPrefill } from "@/modules/gigs/components/gig-form";
import {
  getCategoriesWithSkills,
  getListing,
} from "@/modules/listings/queries";
import { listingIdSchema } from "@/modules/listings/schemas";
import { getServiceAreas } from "@/modules/workers/queries";

const dict = getDictionary();
const t = dict.gigs;

export const metadata: Metadata = { title: t.newTitle };

export default function NewGigPage({
  searchParams,
}: PageProps<"/dashboard/gigs/new">) {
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
        <NewGig searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function NewGig({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard/gigs/new">["searchParams"];
}) {
  const { fromListing } = await searchParams;
  const fromId = listingIdSchema.safeParse(fromListing);
  await requireUser(
    fromId.success
      ? `/dashboard/gigs/new?fromListing=${fromId.data}`
      : "/dashboard/gigs/new",
  );
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  if (!profile.is_client_enabled) notFound();
  const [categories, areas, listing] = await Promise.all([
    getCategoriesWithSkills(),
    getServiceAreas(),
    fromId.success ? getListing(fromId.data) : Promise.resolve(null),
  ]);
  // Only someone else's active listing can prefill (OQ-9).
  const source =
    listing &&
    listing.status === "active" &&
    listing.ownerProfileId !== profile.id
      ? listing
      : null;
  const owner = source ? await getPublicProfile(source.ownerProfileId) : null;
  const prefill: GigPrefill | undefined =
    source && owner?.display_name
      ? {
          listingId: source.id,
          workerProfileId: source.ownerProfileId,
          title: source.title,
          categoryId: source.categoryId,
          skillIds: source.skills.map((s) => s.id),
          deliveryMode:
            source.deliveryMode === "remote"
              ? "remote"
              : source.deliveryMode === "physical"
                ? "physical"
                : null,
          budgetAmountIdr:
            source.priceType === "fixed" || source.priceType === "starting"
              ? source.priceIdr
              : null,
        }
      : undefined;
  return (
    <>
      {prefill && owner?.display_name ? (
        <p className="rounded-md border bg-muted px-3 py-2 text-sm">
          {interpolate(dict.invitations.fromListingIntro, {
            name: owner.display_name,
          })}
        </p>
      ) : null}
      <NewGigForm
        categories={categories}
        areas={areas}
        profile={profile}
        prefill={prefill}
      />
    </>
  );
}

function NewGigForm({
  categories,
  areas,
  profile,
  prefill,
}: {
  categories: Awaited<ReturnType<typeof getCategoriesWithSkills>>;
  areas: Awaited<ReturnType<typeof getServiceAreas>>;
  profile: { timezone: string };
  prefill?: GigPrefill;
}) {
  return (
    <GigForm
      prefill={prefill}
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
