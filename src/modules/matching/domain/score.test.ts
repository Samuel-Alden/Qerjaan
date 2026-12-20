import { describe, expect, it } from "vitest";
import {
  budgetScore,
  type CandidateFeatures,
  components,
  type GigForScoring,
  MAX_SHOWN,
  rankCandidates,
  reliabilityScore,
  reasonsFor,
  SCORING_VERSION,
  skillScore,
  tieBreakKey,
  totalScore,
  WEIGHTS_V1,
} from "./score";

const physical: GigForScoring = {
  id: "gig-1",
  deliveryMode: "physical",
  budgetType: "range",
  budgetMaxIdr: 150_000,
  searchRadiusKm: 10,
};
const remote: GigForScoring = {
  ...physical,
  deliveryMode: "remote",
  searchRadiusKm: null,
};

function cand(over: Partial<CandidateFeatures> = {}): CandidateFeatures {
  return {
    workerProfileId: "w-1",
    skillsMatched: 2,
    skillsRequired: 2,
    distanceBand: "lte5",
    availability: "free",
    priceType: "fixed",
    priceIdr: 100_000,
    reviewCount: 0,
    ratingSum: 0,
    ...over,
  };
}

describe("scoring v1", () => {
  it("uses the approved weights", () => {
    expect(SCORING_VERSION).toBe("v1.1");
    expect(WEIGHTS_V1).toEqual({
      skill: 40,
      availability: 20,
      distance: 15,
      budget: 15,
      reliability: 10,
    });
  });

  it("scores skill coverage proportionally", () => {
    expect(skillScore(cand({ skillsMatched: 3, skillsRequired: 4 }))).toBe(
      7_500,
    );
    expect(skillScore(cand({ skillsMatched: 1, skillsRequired: 3 }))).toBe(
      3_333,
    );
  });

  it("gives a perfect candidate full marks except neutral reliability", () => {
    // 40·1 + 20·1 + 15·1 + 15·1 + 10·0.5 = 95%
    expect(totalScore(components(cand(), physical))).toBe(9_500);
  });

  it("re-normalises remote gigs without the distance weight", () => {
    const parts = components(cand({ distanceBand: null }), remote);
    expect(parts.distance).toBeNull();
    // (40 + 20 + 15 + 5) / 85
    expect(totalScore(parts)).toBe(Math.floor((80 * 10_000) / 85));
  });

  it("uses reviews from three visible ones (v1.1)", () => {
    expect(reliabilityScore(cand({ reviewCount: 2, ratingSum: 10 }))).toBe(
      5_000,
    );
    expect(reliabilityScore(cand({ reviewCount: 3, ratingSum: 15 }))).toBe(
      10_000,
    );
    expect(reliabilityScore(cand({ reviewCount: 3, ratingSum: 3 }))).toBe(0);
    // Average 4 of 5 → 75 %.
    expect(reliabilityScore(cand({ reviewCount: 4, ratingSum: 16 }))).toBe(
      7_500,
    );
  });

  it("treats new workers neutrally, not as zero", () => {
    const parts = components(
      cand({ priceType: null, priceIdr: null, availability: "unknown" }),
      physical,
    );
    expect(parts.reliability).toBe(5_000);
    expect(parts.budget).toBe(5_000);
    expect(parts.availability).toBe(5_000);
  });

  it("scores budget fit: within, above, quote and negotiable", () => {
    expect(budgetScore(cand({ priceIdr: 150_000 }), physical)).toBe(10_000);
    expect(budgetScore(cand({ priceIdr: 225_000 }), physical)).toBe(5_000);
    expect(budgetScore(cand({ priceIdr: 400_000 }), physical)).toBe(0);
    expect(
      budgetScore(cand({ priceType: "quote", priceIdr: null }), physical),
    ).toBe(5_000);
    expect(
      budgetScore(cand({ priceType: "hourly", priceIdr: 999_999 }), physical),
    ).toBe(5_000);
    expect(
      budgetScore(cand(), {
        ...physical,
        budgetType: "negotiable",
        budgetMaxIdr: null,
      }),
    ).toBe(5_000);
  });

  it("ranks closer bands higher, all else equal", () => {
    const ranked = rankCandidates(
      [
        cand({ workerProfileId: "far", distanceBand: "25_50" }),
        cand({ workerProfileId: "near", distanceBand: "lte5" }),
      ],
      physical,
    );
    expect(ranked.map((r) => r.workerProfileId)).toEqual(["near", "far"]);
  });

  it("breaks ties deterministically, independent of input order", () => {
    const list = ["a", "b", "c", "d", "e"].map((id) =>
      cand({ workerProfileId: id }),
    );
    const first = rankCandidates(list, physical).map((r) => r.workerProfileId);
    const second = rankCandidates([...list].reverse(), physical).map(
      (r) => r.workerProfileId,
    );
    expect(first).toEqual(second);
    expect(tieBreakKey("g", "w")).toBe(tieBreakKey("g", "w"));
    expect(tieBreakKey("g1", "w")).not.toBe(tieBreakKey("g2", "w"));
  });

  it("caps the list at the number shown", () => {
    const many = Array.from({ length: 80 }, (_, i) =>
      cand({ workerProfileId: `w-${i}` }),
    );
    expect(rankCandidates(many, physical)).toHaveLength(MAX_SHOWN);
  });

  it("explains with grounded reasons only", () => {
    expect(reasonsFor(cand({ skillsMatched: 1 }), physical)).toEqual([
      { code: "SKILLS_MATCH", matched: 1, required: 2 },
      { code: "WITHIN_RADIUS", km: 10 },
      { code: "AVAILABLE" },
      { code: "PRICE_IN_BUDGET" },
    ]);
    expect(
      reasonsFor(
        cand({
          distanceBand: null,
          availability: "unknown",
          priceIdr: 500_000,
        }),
        remote,
      ),
    ).toEqual([{ code: "SKILLS_MATCH", matched: 2, required: 2 }]);
  });
});
