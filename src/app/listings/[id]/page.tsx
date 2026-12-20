import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { ReportButton } from "@/modules/reports/components/report-button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { formatListingPrice } from "@/modules/listings/format";
import { getListing } from "@/modules/listings/queries";
import { listingIdSchema } from "@/modules/listings/schemas";
import { ProfileAvatar } from "@/modules/profiles/components/profile-avatar";
import { getCurrentUser } from "@/modules/identity/queries";
import { getMyProfile, getPublicProfile } from "@/modules/profiles/queries";
import { getWorkerSettings } from "@/modules/workers/queries";

const dict = getDictionary();
const t = dict.listings;

export const metadata: Metadata = { title: dict.app.name };

export default function ListingPage({ params }: PageProps<"/listings/[id]">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <Listing params={params} />
      </Suspense>
    </section>
  );
}

async function Listing({
  params,
}: {
  params: PageProps<"/listings/[id]">["params"];
}) {
  const { id } = await params;
  const parsed = listingIdSchema.safeParse(id);
  if (!parsed.success) notFound();

  // RLS: anyone sees active listings; owners and moderators also see others.
  const listing = await getListing(parsed.data);
  if (!listing) notFound();
  // Signed-in viewers other than the owner can report it.
  const viewer = (await getCurrentUser()) ? await getMyProfile() : null;
  const [owner, settings] = await Promise.all([
    getPublicProfile(listing.ownerProfileId),
    getWorkerSettings(listing.ownerProfileId),
  ]);

  return (
    <article className="grid gap-5">
      {listing.status !== "active" ? (
        <p
          role="status"
          className="rounded-md border bg-muted px-3 py-2 text-sm"
        >
          {t.status[listing.status]}
        </p>
      ) : null}
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {listing.title}
        </h1>
        <p className="text-sm text-muted-foreground">
          {listing.categoryName} · {t.deliveryMode[listing.deliveryMode]}
        </p>
      </div>
      <p className="text-xl font-semibold">
        {formatListingPrice(listing.priceType, listing.priceIdr)}
      </p>
      {listing.leadTime ? (
        <p className="text-sm">
          {interpolate(t.public.leadTime, { text: listing.leadTime })}
        </p>
      ) : null}
      <p className="whitespace-pre-line">{listing.description}</p>
      {listing.skills.length > 0 ? (
        <section className="grid gap-2" aria-labelledby="listing-skills">
          <h2 id="listing-skills" className="text-lg font-semibold">
            {t.public.skills}
          </h2>
          <ul className="flex flex-wrap gap-2">
            {listing.skills.map((s) => (
              <li
                key={s.id}
                className="rounded-full border bg-muted px-3 py-1 text-sm"
              >
                {s.name}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {owner?.id && owner.display_name ? (
        <Link
          href={`/profiles/${owner.id}`}
          className="flex items-center gap-3 rounded-lg border p-3 hover:bg-muted"
        >
          <ProfileAvatar
            path={owner.avatar_path}
            name={owner.display_name}
            size={48}
          />
          <span className="grid">
            <span className="font-medium">
              {interpolate(t.public.by, { name: owner.display_name })}
            </span>
            {owner.area_label ? (
              <span className="text-sm text-muted-foreground">
                {owner.area_label}
              </span>
            ) : null}
          </span>
        </Link>
      ) : null}
      {settings && !settings.isAvailable ? (
        <p className="text-sm text-muted-foreground">
          {t.public.notTakingWork}
        </p>
      ) : null}
      {listing.status === "active" ? (
        <div>
          {/* OQ-9: hiring always goes through a gig request, prefilled here. */}
          {viewer && viewer.id !== listing.ownerProfileId ? (
            <div className="mb-3">
              <ReportButton targetType="listing" targetId={listing.id} />
            </div>
          ) : null}
          <Button asChild>
            <Link href={`/dashboard/gigs/new?fromListing=${listing.id}`}>
              {dict.invitations.fromListing}
            </Link>
          </Button>
        </div>
      ) : null}
    </article>
  );
}
