"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/identity/queries";
import { REPORT_CATEGORIES, REPORT_TARGETS } from "@/modules/reports/schemas";

export type ModerateState = {
  status: "idle" | "error" | "success";
  message?: string;
};

function messageFor(code: string | undefined): string {
  const e = getDictionary().moderation.errors;
  if (!code) return e.failed;
  if (code.includes("FORBIDDEN")) return e.forbidden;
  if (code.includes("INVALID_REASON")) return e.invalidReason;
  if (code.includes("NO_CHANGE")) return e.noChange;
  if (code.includes("INVALID_TRANSITION")) return e.invalidTransition;
  if (code.includes("CANNOT_SUSPEND_STAFF")) return e.cannotSuspendStaff;
  if (code.includes("OWN_CASE")) return e.ownCase;
  if (code.includes("PARTY_NOT_ACTIVE")) return e.partyNotActive;
  if (code.includes("REPORT_CLOSED")) return e.reportClosed;
  if (code.includes("NOT_FOUND") || code.includes("NO_CONVERSATION"))
    return e.notFound;
  return e.failed;
}

const reason = z.string().trim().min(1).max(2000);
const base = { reportId: z.uuid(), reason };
const schema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("status"),
    ...base,
    to: z.enum(["open", "in_review", "actioned", "dismissed"]),
  }),
  z.object({ op: z.literal("note"), ...base }),
  z.object({
    op: z.enum(["hide", "unhide"]),
    ...base,
    targetType: z.enum(REPORT_TARGETS),
    targetId: z.uuid(),
    category: z.enum(REPORT_CATEGORIES),
  }),
  z.object({
    op: z.enum(["suspend", "reinstate"]),
    ...base,
    profileId: z.uuid(),
    category: z.enum(REPORT_CATEGORIES),
  }),
  z.object({
    op: z.literal("resolve"),
    ...base,
    engagementId: z.uuid(),
    outcome: z.enum(["restore", "complete", "cancel"]),
  }),
]);

/** Every moderator action. The database checks staff rights (aal2) and logs it. */
export async function moderate(
  _prev: ModerateState,
  formData: FormData,
): Promise<ModerateState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard%2Fmoderation");
  const t = getDictionary().moderation;
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { status: "error", message: t.errors.invalidReason };
  const d = parsed.data;
  const supabase = await createClient();
  let error: { message: string } | null = null;
  switch (d.op) {
    case "status":
      ({ error } = await supabase.rpc("mod_update_report", {
        p_report: d.reportId,
        p_status: d.to,
        p_reason: d.reason,
      }));
      break;
    case "note":
      ({ error } = await supabase.rpc("mod_add_note", {
        p_report: d.reportId,
        p_note: d.reason,
      }));
      break;
    case "hide":
    case "unhide":
      ({ error } = await supabase.rpc("mod_set_hidden", {
        p_target_type: d.targetType,
        p_target_id: d.targetId,
        p_hidden: d.op === "hide",
        p_reason: d.reason,
        p_category: d.category,
        p_report: d.reportId,
      }));
      break;
    case "suspend":
    case "reinstate":
      ({ error } = await supabase.rpc("mod_set_suspended", {
        p_profile: d.profileId,
        p_suspended: d.op === "suspend",
        p_reason: d.reason,
        p_category: d.category,
        p_report: d.reportId,
      }));
      break;
    case "resolve":
      ({ error } = await supabase.rpc("mod_resolve_engagement", {
        p_engagement: d.engagementId,
        p_outcome: d.outcome,
        p_reason: d.reason,
        p_report: d.reportId,
      }));
      break;
  }
  if (error) return { status: "error", message: messageFor(error.message) };
  revalidatePath(`/dashboard/moderation/${d.reportId}`);
  return { status: "success", message: t.actions.done };
}

export type ConversationState = {
  status: "idle" | "error" | "success";
  message?: string;
  messages?: {
    id: string;
    sender: string | null;
    body: string;
    isHidden: boolean;
    createdAt: string;
  }[];
};

/** OQ-20: reads the chat a report points to. Logged by the database. */
export async function readReportedConversation(
  _prev: ConversationState,
  formData: FormData,
): Promise<ConversationState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard%2Fmoderation");
  const parsed = z.object(base).safeParse({
    reportId: formData.get("reportId"),
    reason: formData.get("reason"),
  });
  if (!parsed.success)
    return {
      status: "error",
      message: getDictionary().moderation.errors.invalidReason,
    };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mod_read_conversation", {
    p_report: parsed.data.reportId,
    p_reason: parsed.data.reason,
  });
  if (error) return { status: "error", message: messageFor(error.message) };
  return {
    status: "success",
    messages: (data ?? []).map((m) => ({
      id: m.id,
      sender: m.sender_display_name ?? null,
      body: m.body,
      isHidden: m.is_hidden,
      createdAt: m.created_at,
    })),
  };
}

/** Marks the caller's moderation notices as read. */
export async function markModerationNoticesRead(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard");
  const supabase = await createClient();
  await supabase.rpc("mark_my_moderation_notices_read");
  revalidatePath("/dashboard");
}
