import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type EngagementReviews = {
  canReview: boolean;
  windowEndsAt: string;
  myRating: number | null;
  myBody: string | null;
  otherRating: number | null;
  otherBody: string | null;
};

export type PublicReview = {
  id: string;
  rating: number;
  body: string | null;
  reviewerName: string | null;
  month: string;
};

export type RatingSummary = { count: number; sum: number };

/** Review state of one of the caller's completed engagements, or null. */
export async function getEngagementReviews(
  engagementId: string,
): Promise<EngagementReviews | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_engagement_reviews", {
    p_engagement_id: engagementId,
  });
  if (error) throw new Error(`get_engagement_reviews failed: ${error.code}`);
  const r = data?.[0];
  if (!r) return null;
  return {
    canReview: r.can_review,
    windowEndsAt: r.window_ends_at,
    myRating: r.my_rating ?? null,
    myBody: r.my_body ?? null,
    otherRating: r.other_rating ?? null,
    otherBody: r.other_body ?? null,
  };
}

/** A profile's visible reviews in one role (public). */
export async function getProfileReviews(
  profileId: string,
  role: "worker" | "client",
): Promise<PublicReview[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_profile_reviews", {
    p_profile_id: profileId,
    p_role: role,
  });
  if (error) throw new Error(`get_profile_reviews failed: ${error.code}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    rating: r.rating,
    body: r.body ?? null,
    reviewerName: r.reviewer_display_name ?? null,
    month: r.created_at,
  }));
}

/** Visible review totals for one profile in one role (public). */
export async function getRatingSummary(
  profileId: string,
  role: "worker" | "client",
): Promise<RatingSummary> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_rating_summaries", {
    p_profile_ids: [profileId],
    p_role: role,
  });
  if (error) throw new Error(`get_rating_summaries failed: ${error.code}`);
  const r = data?.[0];
  return { count: r?.review_count ?? 0, sum: r?.rating_sum ?? 0 };
}
