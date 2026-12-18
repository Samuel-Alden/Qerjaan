import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n";
import { requireUser } from "@/modules/identity/queries";
import { ListingForm } from "@/modules/listings/components/listing-form";
import { listingErrorFromUrl } from "@/modules/listings/messages";
import {
  getCategoriesWithSkills,
  getMyListing,
} from "@/modules/listings/queries";
import { listingIdSchema } from "@/modules/listings/schemas";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.listings;

export const metadata: Metadata = { title: t.editTitle };

export default function EditListingPage({
  params,
  searchParams,
}: PageProps<"/dashboard/listings/[id]/edit">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link
        href="/dashboard/listings"
        className="text-sm underline underline-offset-4"
      >
        {t.actions.back}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t.editTitle}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <EditListing params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function EditListing({
  params,
  searchParams,
}: {
  params: PageProps<"/dashboard/listings/[id]/edit">["params"];
  searchParams: PageProps<"/dashboard/listings/[id]/edit">["searchParams"];
}) {
  const { id } = await params;
  await requireUser(`/dashboard/listings/${encodeURIComponent(id)}/edit`);
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");

  const parsedId = listingIdSchema.safeParse(id);
  if (!parsedId.success) notFound();
  const listing = await getMyListing(parsedId.data, profile.id);
  // Only the owner edits; archived listings are read-only.
  if (!listing || listing.status === "archived") {
    notFound();
  }

  const query = await searchParams;
  const errorMessage = listingErrorFromUrl(
    typeof query.error === "string" ? query.error : null,
  );
  return (
    <ListingForm
      categories={await getCategoriesWithSkills()}
      listing={listing}
      errorMessage={errorMessage}
    />
  );
}
