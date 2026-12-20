"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { MULTI_LINE_FORBIDDEN } from "@/modules/gigs/schemas";
import { getCurrentUser } from "@/modules/identity/queries";

export type ReviewState = { status: "idle" | "error"; message?: string };

const reviewSchema = z.object({
  engagementId: z.uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  body: z
    .string()
    .trim()
    .max(1000)
    .refine((v) => !MULTI_LINE_FORBIDDEN.test(v))
    .transform((v) => (v === "" ? null : v)),
});

function errorMessage(code: string | null | undefined): string {
  const dict = getDictionary();
  const e = dict.reviews.errors;
  switch (code) {
    case "INVALID_RATING":
      return e.invalidRating;
    case "INVALID_REVIEW":
      return e.invalidReview;
    case "REVIEW_EXISTS":
      return e.exists;
    case "REVIEW_WINDOW_CLOSED":
      return e.closed;
    case "NOT_COMPLETED":
      return e.notCompleted;
    case "ENGAGEMENT_NOT_FOUND":
      return e.notFound;
    case "RATE_LIMITED":
      return e.rateLimited;
    default:
      return dict.auth.errors.generic;
  }
}

export async function submitReview(
  _prev: ReviewState,
  formData: FormData,
): Promise<ReviewState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard%2Fengagements");
  const parsed = reviewSchema.safeParse({
    engagementId: formData.get("engagementId"),
    rating: formData.get("rating"),
    body: formData.get("body") ?? "",
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return {
      status: "error",
      message: errorMessage(
        field === "rating" ? "INVALID_RATING" : "INVALID_REVIEW",
      ),
    };
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_review", {
    p_engagement_id: d.engagementId,
    p_rating: d.rating,
    p_body: d.body as unknown as string,
  });
  if (error) return { status: "error", message: errorMessage(error.message) };
  revalidatePath(`/dashboard/engagements/${d.engagementId}`);
  redirect(`/dashboard/engagements/${d.engagementId}?done=reviewed`);
}
