import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type {
  BudgetType,
  GigDeliveryMode,
  ScheduleType,
} from "@/modules/gigs/schemas";
import type { InvitationStatus } from "@/modules/invitations/schemas";
import type { AgreementPriceType } from "./schemas";

export type TermsVersion = {
  version: number;
  proposedByMe: boolean;
  scope: string;
  deliverables: string | null;
  priceType: AgreementPriceType;
  priceIdr: number;
  estimatedHours: number | null;
  dueAt: string;
  deliveryMode: GigDeliveryMode;
  paymentArrangement: string | null;
  clientConfirmed: boolean;
  workerConfirmed: boolean;
  createdAt: string;
};

export type Agreement = {
  invitationId: string;
  invitationStatus: InvitationStatus;
  termsDeadline: string | null;
  myRole: "client" | "worker";
  otherProfileId: string;
  otherName: string | null;
  gigId: string;
  gigTitle: string;
  gigDescription: string;
  gigDeliverables: string | null;
  gigDeliveryMode: GigDeliveryMode;
  gigBudgetType: BudgetType;
  gigBudgetMinIdr: number | null;
  gigBudgetMaxIdr: number | null;
  gigScheduleType: ScheduleType;
  gigStartsAt: string | null;
  gigEndsAt: string | null;
  gigDeadlineAt: string | null;
  proposedPriceIdr: number | null;
  engagementId: string | null;
  /** Newest first. */
  terms: TermsVersion[];
};

export type EngagementStatus =
  | "confirmed"
  | "in_progress"
  | "completion_submitted"
  | "completed"
  | "cancelled"
  | "under_review";

export type Engagement = {
  id: string;
  invitationId: string;
  gigId: string;
  gigTitle: string;
  gigStatus: string;
  myRole: "client" | "worker";
  otherProfileId: string;
  otherName: string | null;
  otherAvatarPath: string | null;
  status: EngagementStatus;
  scope: string;
  deliverables: string | null;
  priceType: AgreementPriceType;
  priceIdr: number;
  estimatedHours: number | null;
  dueAt: string;
  deliveryMode: GigDeliveryMode;
  paymentArrangement: string | null;
  areaLabel: string | null;
  areaName: string | null;
  address: string | null;
  confirmedAt: string;
  startedAt: string | null;
  completionSubmittedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  cancelNote: string | null;
  cancelledByMe: boolean;
};

export type TimelineEntry = {
  fromStatus: EngagementStatus | null;
  toStatus: EngagementStatus;
  actorRole: "client" | "worker" | "system";
  reason: string | null;
  createdAt: string;
};

type RawTerms = {
  version: number;
  proposed_by_me: boolean;
  scope: string;
  deliverables: string | null;
  price_type: AgreementPriceType;
  price_idr: number;
  estimated_hours: number | null;
  due_at: string;
  delivery_mode: GigDeliveryMode;
  payment_arrangement: string | null;
  client_confirmed: boolean;
  worker_confirmed: boolean;
  created_at: string;
};

/** The agreement for one invitation, for one of its two parties, or null. */
export async function getAgreement(
  invitationId: string,
): Promise<Agreement | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_agreement", {
    p_invitation_id: invitationId,
  });
  if (error) throw new Error(`get_agreement failed: ${error.code}`);
  const r = data?.[0];
  if (!r) return null;
  const terms = (r.terms as unknown as RawTerms[]) ?? [];
  return {
    invitationId: r.invitation_id,
    invitationStatus: r.invitation_status,
    termsDeadline: r.terms_deadline ?? null,
    myRole: r.my_role === "client" ? "client" : "worker",
    otherProfileId: r.other_profile_id,
    otherName: r.other_display_name ?? null,
    gigId: r.gig_id,
    gigTitle: r.gig_title,
    gigDescription: r.gig_description,
    gigDeliverables: r.gig_deliverables ?? null,
    gigDeliveryMode: r.gig_delivery_mode,
    gigBudgetType: r.gig_budget_type,
    gigBudgetMinIdr: r.gig_budget_min_idr ?? null,
    gigBudgetMaxIdr: r.gig_budget_max_idr ?? null,
    gigScheduleType: r.gig_schedule_type,
    gigStartsAt: r.gig_starts_at ?? null,
    gigEndsAt: r.gig_ends_at ?? null,
    gigDeadlineAt: r.gig_deadline_at ?? null,
    proposedPriceIdr: r.proposed_price_idr ?? null,
    engagementId: r.engagement_id ?? null,
    terms: terms.map((t) => ({
      version: t.version,
      proposedByMe: t.proposed_by_me,
      scope: t.scope,
      deliverables: t.deliverables,
      priceType: t.price_type,
      priceIdr: t.price_idr,
      estimatedHours: t.estimated_hours,
      dueAt: t.due_at,
      deliveryMode: t.delivery_mode,
      paymentArrangement: t.payment_arrangement,
      clientConfirmed: t.client_confirmed,
      workerConfirmed: t.worker_confirmed,
      createdAt: t.created_at,
    })),
  };
}

type EngagementRow = {
  id: string;
  invitation_id: string;
  gig_id: string;
  gig_title: string;
  gig_status: string;
  my_role: string;
  other_profile_id: string;
  other_display_name: string | null;
  other_avatar_path: string | null;
  status: EngagementStatus;
  scope: string;
  deliverables: string | null;
  price_type: AgreementPriceType;
  price_idr: number;
  estimated_hours: number | null;
  due_at: string;
  delivery_mode: GigDeliveryMode;
  payment_arrangement: string | null;
  area_label: string | null;
  area_name: string | null;
  address_text: string | null;
  confirmed_at: string;
  started_at: string | null;
  completion_submitted_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  cancel_note: string | null;
  cancelled_by_me: boolean | null;
};

function toEngagement(r: EngagementRow): Engagement {
  return {
    id: r.id,
    invitationId: r.invitation_id,
    gigId: r.gig_id,
    gigTitle: r.gig_title,
    gigStatus: r.gig_status,
    myRole: r.my_role === "client" ? "client" : "worker",
    otherProfileId: r.other_profile_id,
    otherName: r.other_display_name ?? null,
    otherAvatarPath: r.other_avatar_path ?? null,
    status: r.status,
    scope: r.scope,
    deliverables: r.deliverables ?? null,
    priceType: r.price_type,
    priceIdr: r.price_idr,
    estimatedHours: r.estimated_hours ?? null,
    dueAt: r.due_at,
    deliveryMode: r.delivery_mode,
    paymentArrangement: r.payment_arrangement ?? null,
    areaLabel: r.area_label ?? null,
    areaName: r.area_name ?? null,
    address: r.address_text ?? null,
    confirmedAt: r.confirmed_at,
    startedAt: r.started_at ?? null,
    completionSubmittedAt: r.completion_submitted_at ?? null,
    completedAt: r.completed_at ?? null,
    cancelledAt: r.cancelled_at ?? null,
    cancelReason: r.cancel_reason ?? null,
    cancelNote: r.cancel_note ?? null,
    cancelledByMe: r.cancelled_by_me === true,
  };
}

export async function getMyEngagements(): Promise<Engagement[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_engagements");
  if (error) throw new Error(`get_my_engagements failed: ${error.code}`);
  return ((data ?? []) as EngagementRow[]).map(toEngagement);
}

export async function getEngagement(id: string): Promise<Engagement | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_engagements", {
    p_engagement_id: id,
  });
  if (error) throw new Error(`get_my_engagements failed: ${error.code}`);
  const r = (data as EngagementRow[] | null)?.[0];
  return r ? toEngagement(r) : null;
}

/** The status timeline of one engagement (both parties; actors as roles). */
export async function getEngagementTimeline(
  id: string,
): Promise<TimelineEntry[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_engagement_timeline", {
    p_engagement_id: id,
  });
  if (error) throw new Error(`get_engagement_timeline failed: ${error.code}`);
  return (data ?? []).map((r) => ({
    fromStatus: r.from_status ?? null,
    toStatus: r.to_status,
    actorRole:
      r.actor_role === "client" || r.actor_role === "worker"
        ? r.actor_role
        : "system",
    reason: r.reason ?? null,
    createdAt: r.created_at,
  }));
}
