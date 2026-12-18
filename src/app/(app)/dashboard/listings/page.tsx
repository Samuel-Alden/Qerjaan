import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { requireUser } from "@/modules/identity/queries";
import { ListingActions } from "@/modules/listings/components/listing-actions";
import { formatListingPrice } from "@/modules/listings/format";
import { listingDoneMessage } from "@/modules/listings/messages";
import { getListingLimit, getMyListings } from "@/modules/listings/queries";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.listings;

export const metadata: Metadata = { title: t.myTitle };

export default function MyListingsPage({
  searchParams,
}: PageProps<"/dashboard/listings">) {
  return (
    <section className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t.myTitle}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <MyListings searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function MyListings({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard/listings">["searchParams"];
}) {
  await requireUser("/dashboard/listings");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  if (!profile.is_worker_enabled) {
    return <p className="text-muted-foreground">{t.workerOnly}</p>;
  }

  const [listings, limit, params] = await Promise.all([
    getMyListings(profile.id),
    getListingLimit(),
    searchParams,
  ]);
  const done = listingDoneMessage(
    typeof params.done === "string" ? params.done : null,
  );
  const counted = listings.filter((l) => l.status !== "archived").length;

  return (
    <div className="grid gap-6">
      <p className="text-sm text-muted-foreground">{t.myIntro}</p>
      <FormMessage status="success" message={done ?? undefined} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          {interpolate(t.countOf, {
            count: String(counted),
            max: String(limit),
          })}
        </p>
        {counted < limit ? (
          <Button asChild>
            <Link href="/dashboard/listings/new">{t.new}</Link>
          </Button>
        ) : null}
      </div>
      {listings.length === 0 ? (
        <p className="text-muted-foreground">{t.empty}</p>
      ) : (
        <ul className="grid gap-4" aria-label={t.myTitle}>
          {listings.map((l) => (
            <li key={l.id} className="grid gap-3 rounded-lg border p-4">
              <div className="grid gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-medium">{l.title}</h2>
                  <span className="rounded-full border px-2 py-0.5 text-xs">
                    {t.status[l.status]}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {l.categoryName} · {t.deliveryMode[l.deliveryMode]} ·{" "}
                  {formatListingPrice(l.priceType, l.priceIdr)}
                </p>
                {l.pauseReason === "physical_unavailable" ? (
                  <p className="text-sm text-muted-foreground">
                    {t.pausedPhysical}
                  </p>
                ) : null}
                {l.isHidden ? (
                  <p className="text-sm text-destructive">
                    {t.hiddenByModeration}
                  </p>
                ) : null}
              </div>
              <ListingActions
                listingId={l.id}
                status={l.status}
                title={l.title}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
