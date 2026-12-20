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
    reviewCount: 0,
    ratingSum: 0,
  }));

  // Reputation as a worker (M17): visible review totals per candidate.
  if (candidates.length > 0) {
    const { data: ratings, error: ratingsError } = await supabase.rpc(
      "get_rating_summaries",
      {
        p_profile_ids: candidates.map((c) => c.workerProfileId),
        p_role: "worker",
      },
    );
    if (ratingsError)
      throw new Error(`get_rating_summaries failed: ${ratingsError.code}`);
    const byId = new Map((ratings ?? []).map((r) => [r.profile_id, r]));
    for (const c of candidates) {
      const r = byId.get(c.workerProfileId);
      c.reviewCount = r?.review_count ?? 0;
      c.ratingSum = r?.rating_sum ?? 0;
    }
  }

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

export type MatchRun = {
  id: string;
  status:
    | "running"
    | "awaiting_terms"
    | "paused"
    | "succeeded"
    | "exhausted"
    | "stopped"
    | "cancelled";
  attempts: number;
  maxAttempts: number;
  currentWorkerName: string | null;
  currentStatus: string | null;
  currentExpiresAt: string | null;
};

/** The gig's latest automatic run, for its owner, or null. */
export async function getMatchRun(gigId: string): Promise<MatchRun | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_match_run", {
    p_gig_id: gigId,
  });
  if (error) throw new Error(`get_match_run failed: ${error.code}`);
  const r = data?.[0];
  if (!r) return null;
  return {
    id: r.id,
    status: r.status,
    attempts: r.attempts,
    maxAttempts: r.max_attempts,
    currentWorkerName: r.current_worker_name ?? null,
    currentStatus: r.current_status ?? null,
    currentExpiresAt: r.current_expires_at ?? null,
  };
}
