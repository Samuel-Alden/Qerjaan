import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type {
  BudgetType,
  GigDeliveryMode,
  ScheduleType,
} from "@/modules/gigs/schemas";
import type { DeclineReason, InvitationStatus } from "./schemas";

export type GigInvitation = {
  id: string;
  workerProfileId: string;
  /** Null when the worker's profile is no longer visible. */
  workerName: string | null;
  workerAvatarPath: string | null;
  status: InvitationStatus;
  declineReason: DeclineReason | null;
  note: string | null;
  proposedPriceIdr: number | null;
  expiresAt: string;
  createdAt: string;
};

export type InboxItem = {
  id: string;
  gigTitle: string;
  deliveryMode: GigDeliveryMode;
  areaLabel: string | null;
  clientName: string;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
};

export type InvitationDetail = {
  id: string;
  status: InvitationStatus;
  expiresAt: string;
  declineReason: DeclineReason | null;
  note: string | null;
  proposedPriceIdr: number | null;
  clientProfileId: string;
  clientName: string;
  clientAvatarPath: string | null;
  gigId: string;
  gigTitle: string;
  gigDescription: string;
  gigDeliverables: string | null;
  categoryName: string;
  skillNames: string[];
  deliveryMode: GigDeliveryMode;
  budgetType: BudgetType;
  budgetMinIdr: number | null;
  budgetMaxIdr: number | null;
  scheduleType: ScheduleType;
  startsAt: string | null;
  endsAt: string | null;
  deadlineAt: string | null;
  areaLabel: string | null;
  distanceBand: string | null;
  /** Only after acceptance (OQ-2). */
  areaName: string | null;
  address: string | null;
};

/** The client's invitations for one of their gigs (RPC checks ownership). */
export async function getGigInvitations(
  gigId: string,
): Promise<GigInvitation[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_gig_invitations", {
    p_gig_id: gigId,
  });
  if (error) {
    if (error.message === "GIG_NOT_FOUND") return [];
    throw new Error(`get_gig_invitations failed: ${error.code}`);
  }
  return (data ?? []).map((r) => ({
    id: r.id,
    workerProfileId: r.worker_profile_id,
    workerName: r.worker_display_name ?? null,
    workerAvatarPath: r.worker_avatar_path ?? null,
    status: r.status,
    declineReason: r.decline_reason ?? null,
    note: r.note ?? null,
    proposedPriceIdr: r.proposed_price_idr ?? null,
    expiresAt: r.expires_at,
    createdAt: r.created_at,
  }));
}

/** The signed-in worker's inbox, active invitations first. */
export async function getMyInvitations(): Promise<InboxItem[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_invitations");
  if (error) throw new Error(`get_my_invitations failed: ${error.code}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    gigTitle: r.gig_title,
    deliveryMode: r.gig_delivery_mode,
    areaLabel: r.gig_area_label ?? null,
    clientName: r.client_display_name,
    status: r.status,
    expiresAt: r.expires_at,
    createdAt: r.created_at,
  }));
}

/** One invitation for the invited worker, or null (not theirs / not visible). */
export async function getInvitation(
  id: string,
): Promise<InvitationDetail | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_invitation", {
    p_invitation_id: id,
  });
  if (error) throw new Error(`get_invitation failed: ${error.code}`);
  const r = data?.[0];
  if (!r) return null;
  return {
    id: r.id,
    status: r.status,
    expiresAt: r.expires_at,
    declineReason: r.decline_reason ?? null,
    note: r.note ?? null,
    proposedPriceIdr: r.proposed_price_idr ?? null,
    clientProfileId: r.client_profile_id,
    clientName: r.client_display_name,
    clientAvatarPath: r.client_avatar_path ?? null,
    gigId: r.gig_id,
    gigTitle: r.gig_title,
    gigDescription: r.gig_description,
    gigDeliverables: r.gig_deliverables ?? null,
    categoryName: r.category_name,
    skillNames: r.skill_names ?? [],
    deliveryMode: r.delivery_mode,
    budgetType: r.budget_type,
    budgetMinIdr: r.budget_min_idr ?? null,
    budgetMaxIdr: r.budget_max_idr ?? null,
    scheduleType: r.schedule_type,
    startsAt: r.starts_at ?? null,
    endsAt: r.ends_at ?? null,
    deadlineAt: r.deadline_at ?? null,
    areaLabel: r.area_label ?? null,
    distanceBand: r.distance_band ?? null,
    areaName: r.area_name ?? null,
    address: r.address_text ?? null,
  };
}
