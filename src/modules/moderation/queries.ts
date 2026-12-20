import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];
export type ReportStatus = Enums["report_status"];
export type ReportTarget = Enums["report_target_type"];
export type ReportCategory = Enums["report_category"];

/** Staff status of the caller, and whether this session has two-factor. */
export async function getStaffAccess(): Promise<{
  isStaff: boolean;
  aal2: boolean;
}> {
  await connection();
  const supabase = await createClient();
  const [{ data: isStaff }, { data: aal }] = await Promise.all([
    supabase.rpc("am_i_staff"),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  return { isStaff: isStaff === true, aal2: aal?.currentLevel === "aal2" };
}

export type QueueItem = {
  id: string;
  targetType: ReportTarget;
  targetDisplayName: string | null;
  category: ReportCategory;
  status: ReportStatus;
  hasDescription: boolean;
  assignedToMe: boolean;
  openOnTarget: number;
  createdAt: string;
};

/** The moderation queue. The database refuses anyone but two-factor staff. */
export async function listReports(
  status: ReportStatus | null,
): Promise<QueueItem[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mod_list_reports", {
    p_status: status ?? undefined,
    p_limit: 100,
  });
  if (error) throw new Error(`mod_list_reports failed: ${error.code}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    targetType: r.target_type,
    targetDisplayName: r.target_display_name ?? null,
    category: r.category,
    status: r.status,
    hasDescription: r.has_description,
    assignedToMe: r.assigned_to_me ?? false,
    openOnTarget: r.open_on_target,
    createdAt: r.created_at,
  }));
}

export type ModAction = {
  action: Enums["moderation_action_type"];
  reason: string;
  detail: Record<string, unknown>;
  createdAt: string;
  reportId: string | null;
  byMe: boolean;
};

export type ReportDetail = {
  id: string;
  targetType: ReportTarget;
  targetId: string;
  category: ReportCategory;
  status: ReportStatus;
  description: string | null;
  snapshot: Record<string, unknown>;
  createdAt: string;
  assignedToMe: boolean;
  reporter: { id: string; display_name: string } | null;
  targetProfile: {
    id: string;
    display_name: string;
    status: string;
    is_staff: boolean;
    reports_total: number;
    reports_actioned: number;
  } | null;
  targetState: Record<string, unknown> & { exists: boolean };
  /** The owner's engagements frozen under review (e.g. by a suspension). */
  frozenEngagements: {
    id: string;
    status_before_review: string | null;
    other_display_name: string;
  }[];
  actions: ModAction[];
};

export async function getReport(id: string): Promise<ReportDetail | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mod_get_report", {
    p_report: id,
  });
  if (error) {
    if (error.code === "P0002" || error.code === "22P02") return null;
    throw new Error(`mod_get_report failed: ${error.code}`);
  }
  const r = data as Record<string, unknown>;
  const actions = (r.actions as Record<string, unknown>[]).map((a) => ({
    action: a.action as ModAction["action"],
    reason: a.reason as string,
    detail: (a.detail ?? {}) as Record<string, unknown>,
    createdAt: a.created_at as string,
    reportId: (a.report_id as string | null) ?? null,
    byMe: a.by_me === true,
  }));
  return {
    id: r.id as string,
    targetType: r.target_type as ReportTarget,
    targetId: r.target_id as string,
    category: r.category as ReportCategory,
    status: r.status as ReportStatus,
    description: (r.description as string | null) ?? null,
    snapshot: (r.snapshot ?? {}) as Record<string, unknown>,
    createdAt: r.created_at as string,
    assignedToMe: r.assigned_to_me === true,
    reporter: (r.reporter as ReportDetail["reporter"]) ?? null,
    targetProfile: (r.target_profile as ReportDetail["targetProfile"]) ?? null,
    targetState: r.target_state as ReportDetail["targetState"],
    frozenEngagements: (r.frozen_engagements ??
      []) as ReportDetail["frozenEngagements"],
    actions,
  };
}

export type ModerationNotice = {
  id: string;
  type: Enums["moderation_notice_type"];
  targetType: ReportTarget | null;
  category: ReportCategory | null;
  isRead: boolean;
  createdAt: string;
};

/** What the caller has been told about moderation (also when suspended). */
export async function getMyModerationNotices(): Promise<ModerationNotice[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_moderation_notices");
  if (error) throw new Error(`get_my_moderation_notices failed: ${error.code}`);
  return (data ?? []).map((n) => ({
    id: n.id,
    type: n.type,
    targetType: n.target_type ?? null,
    category: n.category ?? null,
    isRead: n.is_read,
    createdAt: n.created_at,
  }));
}
