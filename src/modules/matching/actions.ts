"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { getMyGig } from "@/modules/gigs/queries";
import { gigIdSchema } from "@/modules/gigs/schemas";
import { getCurrentUser } from "@/modules/identity/queries";
import { getEligibleWorkers } from "./queries";

export type AutoMatchState = { status: "idle" | "error"; message?: string };

/** How many ranked candidates a run stores (mirrors app_config). */
const MAX_RUN_CANDIDATES = 50;

function autoError(code: string | null | undefined): string {
  const dict = getDictionary();
  const e = dict.autoMatch.errors;
  switch (code) {
    case "INVITATIONS_ACTIVE":
      return e.invitationsActive;
    case "AUTO_MATCH_ACTIVE":
      return e.active;
    case "GIG_NOT_OPEN":
      return e.gigNotOpen;
    case "RUN_NOT_FOUND":
    case "GIG_NOT_FOUND":
      return e.notFound;
    case "RATE_LIMITED":
      return e.rateLimited;
    case "NONE":
      return dict.autoMatch.none;
    default:
      return dict.auth.errors.generic;
  }
}

async function requireGigId(formData: FormData): Promise<string | null> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard%2Fgigs");
  const id = gigIdSchema.safeParse(formData.get("gigId"));
  return id.success ? id.data : null;
}

/**
 * Starts an automatic run: ranks the eligible workers with scoring v1 and
 * hands the database the snapshot. The database re-checks eligibility before
 * every invitation, so the snapshot cannot widen who is reached.
 */
export async function startAutoMatch(
  _prev: AutoMatchState,
  formData: FormData,
): Promise<AutoMatchState> {
  const gigId = await requireGigId(formData);
  if (!gigId) return { status: "error", message: autoError(null) };
  const gig = await getMyGig(gigId);
  if (!gig) return { status: "error", message: autoError("GIG_NOT_FOUND") };
  const result = await getEligibleWorkers(gig);
  if (!result.ok) return { status: "error", message: autoError(result.code) };
  if (result.candidates.length === 0)
    return { status: "error", message: autoError("NONE") };
  const snapshot = result.candidates.slice(0, MAX_RUN_CANDIDATES).map((c) => ({
    worker_profile_id: c.workerProfileId,
    score: c.score,
    components: c.components,
  }));
  const supabase = await createClient();
  const { data: runId, error } = await supabase.rpc("start_match_run", {
    p_gig_id: gigId,
    p_candidates: snapshot,
  });
  if (error) return { status: "error", message: autoError(error.message) };
  // Null: nobody in the snapshot is eligible any more.
  if (!runId) return { status: "error", message: autoError("NONE") };
  revalidatePath(`/dashboard/gigs/${gigId}`);
  redirect(`/dashboard/gigs/${gigId}?auto=started`);
}

export async function stopAutoMatch(
  _prev: AutoMatchState,
  formData: FormData,
): Promise<AutoMatchState> {
  const gigId = await requireGigId(formData);
  if (!gigId) return { status: "error", message: autoError(null) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("stop_match_run", { p_gig_id: gigId });
  if (error) return { status: "error", message: autoError(error.message) };
  revalidatePath(`/dashboard/gigs/${gigId}`);
  redirect(`/dashboard/gigs/${gigId}?auto=stopped`);
}

export async function resumeAutoMatch(
  _prev: AutoMatchState,
  formData: FormData,
): Promise<AutoMatchState> {
  const gigId = await requireGigId(formData);
  if (!gigId) return { status: "error", message: autoError(null) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("resume_match_run", { p_gig_id: gigId });
  if (error) return { status: "error", message: autoError(error.message) };
  revalidatePath(`/dashboard/gigs/${gigId}`);
  redirect(`/dashboard/gigs/${gigId}?auto=resumed`);
}
