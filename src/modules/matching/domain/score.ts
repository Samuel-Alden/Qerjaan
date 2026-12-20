/**
 * Scoring v1 (PRD §7.2, approved by the product owner 2026-12-19).
 *
 * Pure and deterministic: no I/O, no clock, no randomness. Hard filters run in
 * the database (`search_eligible_workers`); this module only ranks what passed
 * and picks the reasons shown to the client. Clients never see the score.
 *
 * All arithmetic is in integers (basis points, 0–10 000) so results are
 * reproducible. Changing weights is a product decision (AGENTIC_WORKFLOW §8).
 */

/** v1.1 (M17): reliability from reviews once a worker has enough of them. */
export const SCORING_VERSION = "v1.1";

/** Visible reviews before they affect reliability (mirrors app_config review_min_count). */
export const MIN_REVIEWS = 3;

/** Weights in percent. Distance applies to in-person gigs only. */
export const WEIGHTS_V1 = {
  skill: 40,
  availability: 20,
  distance: 15,
  budget: 15,
  reliability: 10,
} as const;

export const MAX_SHOWN = 50;
export const PAGE_SIZE = 10;

const FULL = 10_000;
const NEUTRAL = 5_000;

export type DistanceBand = "lte5" | "5_10" | "10_25" | "25_50";
export type Availability = "free" | "unknown";
export type PriceType = "fixed" | "starting" | "hourly" | "quote";

/** One row of `search_eligible_workers`. */
export type CandidateFeatures = {
  workerProfileId: string;
  skillsMatched: number;
  skillsRequired: number;
  distanceBand: DistanceBand | null;
  availability: Availability;
  priceType: PriceType | null;
  priceIdr: number | null;
  /** Visible reviews as a worker (M17); 0 when none. */
  reviewCount: number;
  ratingSum: number;
};

export type GigForScoring = {
  id: string;
  deliveryMode: "physical" | "remote";
  budgetType: "fixed" | "range" | "negotiable";
  budgetMaxIdr: number | null;
  searchRadiusKm: number | null;
};

export type Reason =
  | { code: "SKILLS_MATCH"; matched: number; required: number }
  | { code: "WITHIN_RADIUS"; km: number }
  | { code: "AVAILABLE" }
  | { code: "PRICE_IN_BUDGET" };

export type ScoreComponents = {
  skill: number;
  availability: number;
  distance: number | null;
  budget: number;
  reliability: number;
};

export type Ranked<T extends CandidateFeatures> = T & {
  score: number;
  components: ScoreComponents;
  reasons: Reason[];
};

const BAND_SCORE: Record<DistanceBand, number> = {
  lte5: FULL,
  "5_10": 7_500,
  "10_25": 5_000,
  "25_50": 2_500,
};

function clamp(n: number): number {
  return Math.min(FULL, Math.max(0, n));
}

/** Prices that can be compared with a total budget (OQ-16). */
function comparablePrice(c: CandidateFeatures): number | null {
  return (c.priceType === "fixed" || c.priceType === "starting") &&
    c.priceIdr !== null
    ? c.priceIdr
    : null;
}

export function skillScore(c: CandidateFeatures): number {
  if (c.skillsRequired <= 0) return 0;
  return clamp(Math.floor((c.skillsMatched * FULL) / c.skillsRequired));
}

export function availabilityScore(c: CandidateFeatures): number {
  return c.availability === "free" ? FULL : NEUTRAL;
}

export function distanceScore(c: CandidateFeatures): number {
  return c.distanceBand ? BAND_SCORE[c.distanceBand] : 0;
}

/**
 * Within budget scores full marks; above it falls off linearly to zero at
 * twice the maximum. No comparable price or a negotiable budget is neutral.
 */
export function budgetScore(c: CandidateFeatures, gig: GigForScoring): number {
  const price = comparablePrice(c);
  if (price === null || gig.budgetType === "negotiable") return NEUTRAL;
  const max = gig.budgetMaxIdr;
  if (max === null || max <= 0) return NEUTRAL;
  if (price <= max) return FULL;
  return clamp(FULL - Math.floor(((price - max) * FULL) / max));
}

/**
 * Neutral below MIN_REVIEWS, so new workers are not buried (PRD §7.2);
 * otherwise the average rating mapped from 1–5 stars to 0–10 000.
 */
export function reliabilityScore(c: CandidateFeatures): number {
  if (c.reviewCount < MIN_REVIEWS) return NEUTRAL;
  return clamp(
    Math.floor(((c.ratingSum - c.reviewCount) * FULL) / (c.reviewCount * 4)),
  );
}

export function components(
  c: CandidateFeatures,
  gig: GigForScoring,
): ScoreComponents {
  return {
    skill: skillScore(c),
    availability: availabilityScore(c),
    distance: gig.deliveryMode === "physical" ? distanceScore(c) : null,
    budget: budgetScore(c, gig),
    reliability: reliabilityScore(c),
  };
}

/**
 * Weighted total in basis points. For remote gigs the distance weight is
 * dropped and the rest re-normalised over the remaining 85%.
 */
export function totalScore(parts: ScoreComponents): number {
  const w = WEIGHTS_V1;
  let sum =
    parts.skill * w.skill +
    parts.availability * w.availability +
    parts.budget * w.budget +
    parts.reliability * w.reliability;
  let weight = w.skill + w.availability + w.budget + w.reliability;
  if (parts.distance !== null) {
    sum += parts.distance * w.distance;
    weight += w.distance;
  }
  return Math.floor(sum / weight);
}

/** FNV-1a (32-bit): a stable, spread-out tie-break that ignores account age. */
export function tieBreakKey(gigId: string, workerId: string): number {
  let h = 0x811c9dc5;
  const s = `${gigId}:${workerId}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 2–4 grounded reasons (PRD §7.3). Skill coverage is always first. */
export function reasonsFor(c: CandidateFeatures, gig: GigForScoring): Reason[] {
  const reasons: Reason[] = [
    {
      code: "SKILLS_MATCH",
      matched: c.skillsMatched,
      required: c.skillsRequired,
    },
  ];
  if (gig.deliveryMode === "physical" && c.distanceBand && gig.searchRadiusKm) {
    reasons.push({ code: "WITHIN_RADIUS", km: gig.searchRadiusKm });
  }
  if (c.availability === "free") reasons.push({ code: "AVAILABLE" });
  const price = comparablePrice(c);
  if (
    price !== null &&
    gig.budgetType !== "negotiable" &&
    gig.budgetMaxIdr !== null &&
    price <= gig.budgetMaxIdr
  ) {
    reasons.push({ code: "PRICE_IN_BUDGET" });
  }
  return reasons.slice(0, 4);
}

/**
 * Ranks eligible candidates: highest score first, then a stable per-gig
 * tie-break, then the profile id. Returns at most `MAX_SHOWN`.
 */
export function rankCandidates<T extends CandidateFeatures>(
  candidates: readonly T[],
  gig: GigForScoring,
): Ranked<T>[] {
  const keyed = candidates.map((c) => {
    const parts = components(c, gig);
    const ranked: Ranked<T> = {
      ...c,
      score: totalScore(parts),
      components: parts,
      reasons: reasonsFor(c, gig),
    };
    return { ranked, tie: tieBreakKey(gig.id, c.workerProfileId) };
  });
  keyed.sort(
    (a, b) =>
      b.ranked.score - a.ranked.score ||
      a.tie - b.tie ||
      (a.ranked.workerProfileId < b.ranked.workerProfileId ? -1 : 1),
  );
  return keyed.slice(0, MAX_SHOWN).map((k) => k.ranked);
}
