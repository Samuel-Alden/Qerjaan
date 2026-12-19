import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n";
import {
  browseQuery,
  isDistanceBand,
  nextCursor,
  parseBrowseFilters,
} from "@/modules/listings/browse";
import { BrowseFilters } from "@/modules/listings/components/browse-filters";
import { formatListingPrice } from "@/modules/listings/format";
import {
  getCategoriesWithSkills,
  searchListings,
} from "@/modules/listings/queries";
import { ProfileAvatar } from "@/modules/profiles/components/profile-avatar";
import { getServiceAreas } from "@/modules/workers/queries";

const dict = getDictionary();
const t = dict.browse;

export const metadata: Metadata = { title: t.title };

export default function BrowsePage({ searchParams }: PageProps<"/listings">) {
  return (
    <section className="mx-auto grid w-full max-w-4xl gap-6 px-4 py-10 sm:px-6">
      <div className="grid gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
        <p className="text-muted-foreground">{t.intro}</p>
      </div>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <Browse searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Browse({
  searchParams,
}: {
  searchParams: PageProps<"/listings">["searchParams"];
}) {
  const { filters, invalid } = parseBrowseFilters(await searchParams);
  const [categories, areas, results] = await Promise.all([
    getCategoriesWithSkills(),
    getServiceAreas(),
    searchListings(filters),
  ]);
  const last = results.length === 20 ? results[results.length - 1] : undefined;
  const withoutCursor = { ...filters, cursor: undefined };

  return (
    <div className="grid gap-6">
      {invalid ? (
        <p
          role="status"
          className="rounded-md border bg-muted px-3 py-2 text-sm"
        >
          {t.invalid}
        </p>
      ) : null}
      <BrowseFilters categories={categories} areas={areas} filters={filters} />
      {!filters.area ? (
        <p className="text-sm text-muted-foreground">{t.chooseArea}</p>
      ) : null}

      <section aria-labelledby="results-heading" className="grid gap-3">
        <h2 id="results-heading" className="text-lg font-semibold">
          {t.results}
        </h2>
        {results.length === 0 ? (
          <p className="text-muted-foreground">{t.none}</p>
        ) : (
          <ul className="grid gap-3" aria-labelledby="results-heading">
            {results.map((r) => (
              <li
                key={r.id}
                className="grid gap-2 rounded-lg border p-4 sm:grid-cols-[1fr_auto]"
              >
                <div className="grid gap-1">
                  <Link
                    href={`/listings/${r.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {r.title}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {r.categoryName} ·{" "}
                    {dict.listings.deliveryMode[r.deliveryMode]}
                    {isDistanceBand(r.distanceBand)
                      ? ` · ${t.band[r.distanceBand]}`
                      : null}
                  </p>
                  <div className="flex items-center gap-2 text-sm">
                    <ProfileAvatar
                      path={r.ownerAvatarPath}
                      name={r.ownerName}
                      size={24}
                    />
                    <span>{r.ownerName}</span>
                    {r.ownerAreaLabel ? (
                      <span className="text-muted-foreground">
                        · {r.ownerAreaLabel}
                      </span>
                    ) : null}
                    {r.ownerIsAvailable === false ? (
                      <span className="text-muted-foreground">
                        · {t.notTakingWork}
                      </span>
                    ) : null}
                  </div>
                </div>
                <p className="font-medium sm:text-right">
                  {formatListingPrice(r.priceType, r.priceIdr)}
                </p>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-4 text-sm">
          {filters.cursor ? (
            <Link
              href={`/listings${browseQuery(withoutCursor)}`}
              className="underline underline-offset-4"
            >
              {t.first}
            </Link>
          ) : null}
          {last ? (
            <Link
              href={`/listings${browseQuery({ ...withoutCursor, cursor: nextCursor(last) })}`}
              className="underline underline-offset-4"
            >
              {t.next}
            </Link>
          ) : null}
        </div>
      </section>
    </div>
  );
}
