import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type {
  BudgetType,
  CancelReason,
  GigDeliveryMode,
  GigStatus,
  ScheduleType,
} from "./schemas";

export type GigSummary = {
  id: string;
  title: string;
  deliveryMode: GigDeliveryMode;
  budgetType: BudgetType;
  budgetMinIdr: number | null;
  budgetMaxIdr: number | null;
  scheduleType: ScheduleType;
  startsAt: string | null;
  endsAt: string | null;
  deadlineAt: string | null;
  status: GigStatus;
  /** The status with lazy expiry applied (OQ-12, ADR-5). */
  effectiveStatus: GigStatus;
  areaLabel: string | null;
};

export type GigDetail = GigSummary & {
  categoryId: string;
  categoryName: string;
  description: string;
  deliverables: string | null;
  budgetIsStrict: boolean;
  cancelReason: CancelReason | null;
  skills: { id: string; name: string }[];
  /** Owner-only; null for remote gigs and drafts without a location. */
  location: {
    areaId: string;
    areaName: string;
    district: string;
    searchRadiusM: number;
    address: string | null;
  } | null;
};

type SummaryRow = {
  id: string;
  title: string;
  delivery_mode: GigDeliveryMode;
  budget_type: BudgetType;
  budget_min_idr: number | null;
  budget_max_idr: number | null;
  schedule_type: ScheduleType;
  starts_at: string | null;
  ends_at: string | null;
  deadline_at: string | null;
  status: GigStatus;
  effective_status: GigStatus;
  area_label: string | null;
};

function toSummary(r: SummaryRow): GigSummary {
  return {
    id: r.id,
    title: r.title,
    deliveryMode: r.delivery_mode,
    budgetType: r.budget_type,
    budgetMinIdr: r.budget_min_idr,
    budgetMaxIdr: r.budget_max_idr,
    scheduleType: r.schedule_type,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    deadlineAt: r.deadline_at,
    status: r.status,
    effectiveStatus: r.effective_status,
    areaLabel: r.area_label,
  };
}

/** The signed-in client's gigs, most recently changed first. */
export async function getMyGigs(): Promise<GigSummary[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_gigs");
  if (error) throw new Error(`get_my_gigs failed: ${error.code}`);
  return ((data ?? []) as SummaryRow[]).map(toSummary);
}

type DetailRow = {
  category_id: string;
  description: string;
  deliverables: string | null;
  budget_is_strict: boolean;
  cancel_reason: CancelReason | null;
  categories: { name_id: string } | null;
  gig_request_skills: {
    skill_id: string;
    skills: { name_id: string } | null;
  }[];
  gig_locations: {
    service_area_id: string;
    search_radius_m: number;
    address_text: string | null;
    service_areas: { name: string; district: string } | null;
  } | null;
};

/** One of the caller's own gigs with everything the owner may see, or null. */
export async function getMyGig(id: string): Promise<GigDetail | null> {
  await connection();
  const supabase = await createClient();
  const { data: summary, error: summaryError } = await supabase.rpc(
    "get_my_gigs",
    { p_gig_id: id },
  );
  if (summaryError) throw new Error(`get_my_gigs failed: ${summaryError.code}`);
  const row = (summary as SummaryRow[] | null)?.[0];
  if (!row) return null;

  const { data, error } = await supabase
    .from("gig_requests")
    .select(
      "category_id, description, deliverables, budget_is_strict, cancel_reason, categories(name_id), gig_request_skills(skill_id, skills(name_id)), gig_locations(service_area_id, search_radius_m, address_text, service_areas(name, district))",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`gig_requests failed: ${error.code}`);
  if (!data) return null;
  const d = data as unknown as DetailRow;
  const loc = d.gig_locations;

  return {
    ...toSummary(row),
    categoryId: d.category_id,
    categoryName: d.categories?.name_id ?? "",
    description: d.description,
    deliverables: d.deliverables,
    budgetIsStrict: d.budget_is_strict,
    cancelReason: d.cancel_reason,
    // RLS drops skills that are no longer usable.
    skills: d.gig_request_skills.flatMap((s) =>
      s.skills ? [{ id: s.skill_id, name: s.skills.name_id }] : [],
    ),
    location: loc
      ? {
          areaId: loc.service_area_id,
          areaName: loc.service_areas?.name ?? "",
          district: loc.service_areas?.district ?? "",
          searchRadiusM: loc.search_radius_m,
          address: loc.address_text,
        }
      : null,
  };
}
