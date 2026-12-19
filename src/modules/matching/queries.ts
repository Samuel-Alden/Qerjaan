import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { GigDetail } from "@/modules/gigs/queries";
import {
  type Availability,
  type CandidateFeatures,
  type DistanceBand,
  type PriceType,
  type Ranked,
  rankCandidates,
} from "./domain/score";

export type Candidate = CandidateFeatures & {
  displayName: string;
  avatarPath: string | null;
  areaLabel: string | null;
  listingId: string | null;
  listingTitle: string | null;
};

export type EligibleWorkersResult =
  | { ok: true; candidates: Ranked<Candidate>[] }
  | { ok: false; code: "RATE_LIMITED" | "GIG_NOT_OPEN" | "GIG_NOT_FOUND" };

const BANDS = new Set(["lte5", "5_10", "10_25", "25_50"]);
const AVAILABILITY = new Set(["free", "unknown"]);

/**
 * Eligible workers for one of the caller's open gigs, ranked by scoring v1
 * (best 50). Hard filters and owner checks run in the database; the result
 * carries distance bands only, never metres or coordinates.
 */
export async function getEligibleWorkers(
  gig: GigDetail,
): Promise<EligibleWorkersResult> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_eligible_workers", {
    p_gig_id: gig.id,
  });
  if (error) {
    if (
      error.message === "RATE_LIMITED" ||
      error.message === "GIG_NOT_OPEN" ||
      error.message === "GIG_NOT_FOUND"
    ) {
      return { ok: false, code: error.message };
    }
    throw new Error(`search_eligible_workers failed: ${error.code}`);
  }

  const candidates: Candidate[] = (data ?? []).map((r) => ({
    workerProfileId: r.worker_profile_id,
    displayName: r.display_name,
    avatarPath: r.avatar_path,
    areaLabel: r.area_label,
    skillsMatched: r.skills_matched,
    skillsRequired: r.skills_required,
    distanceBand: BANDS.has(r.distance_band)
      ? (r.distance_band as DistanceBand)
      : null,
    availability: AVAILABILITY.has(r.availability)
      ? (r.availability as Availability)
      : "unknown",
    priceType: (r.price_type as PriceType | null) ?? null,
    priceIdr: r.price_idr ?? null,
    listingId: r.listing_id ?? null,
    listingTitle: r.listing_title ?? null,
  }));

  return {
    ok: true,
    candidates: rankCandidates(candidates, {
      id: gig.id,
      deliveryMode: gig.deliveryMode,
      budgetType: gig.budgetType,
      budgetMaxIdr: gig.budgetMaxIdr,
      searchRadiusKm: gig.location ? gig.location.searchRadiusM / 1000 : null,
    }),
  };
}
