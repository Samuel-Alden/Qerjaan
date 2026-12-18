import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n";
import { requireUser } from "@/modules/identity/queries";
import { ListingForm } from "@/modules/listings/components/listing-form";
import { getCategoriesWithSkills } from "@/modules/listings/queries";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.listings;

export const metadata: Metadata = { title: t.newTitle };

export default function NewListingPage() {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link
        href="/dashboard/listings"
        className="text-sm underline underline-offset-4"
      >
        {t.actions.back}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t.newTitle}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <NewListing />
      </Suspense>
    </section>
  );
}

async function NewListing() {
  await requireUser("/dashboard/listings/new");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  if (!profile.is_worker_enabled) {
    return <p className="text-muted-foreground">{t.workerOnly}</p>;
  }
  return <ListingForm categories={await getCategoriesWithSkills()} />;
}
