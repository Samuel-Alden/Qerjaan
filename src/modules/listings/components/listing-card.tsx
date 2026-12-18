import Link from "next/link";
import { getDictionary } from "@/lib/i18n";
import { formatListingPrice } from "../format";
import type { ListingDetail } from "../queries";

/** Public summary of a listing, linking to its page. */
export function ListingCard({ listing }: { listing: ListingDetail }) {
  const t = getDictionary().listings;
  return (
    <li className="grid gap-1 rounded-lg border p-4">
      <Link
        href={`/listings/${listing.id}`}
        className="font-medium underline-offset-4 hover:underline"
      >
        {listing.title}
      </Link>
      <p className="text-sm text-muted-foreground">
        {listing.categoryName} · {t.deliveryMode[listing.deliveryMode]}
      </p>
      <p className="text-sm font-medium">
        {formatListingPrice(listing.priceType, listing.priceIdr)}
      </p>
    </li>
  );
}
