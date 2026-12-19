"use server";

import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/identity/queries";
import { conversationIdSchema, messageSchema } from "./schemas";

export type SendState = {
  status: "idle" | "error" | "success";
  message?: string;
  /** The sent message, so the sender sees it at once (Realtime may follow). */
  sent?: { id: string; body: string; createdAt: string };
};

function errorMessage(code: string | null | undefined): string {
  const dict = getDictionary();
  const e = dict.messaging.errors;
  switch (code) {
    case "CONVERSATION_CLOSED":
      return e.closed;
    case "INVALID_MESSAGE":
    case "invalid":
      return e.invalid;
    case "CONVERSATION_NOT_FOUND":
      return e.notFound;
    case "RATE_LIMITED":
      return e.rateLimited;
    case "PROFILE_NOT_ACTIVE":
      return dict.profiles.errors.suspended;
    default:
      return dict.auth.errors.generic;
  }
}

export async function sendMessage(
  _prev: SendState,
  formData: FormData,
): Promise<SendState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard%2Fconversations");
  const parsed = messageSchema.safeParse({
    conversationId: formData.get("conversationId"),
    body: formData.get("body") ?? "",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: errorMessage(parsed.error.issues[0]?.message),
    };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("send_message", {
    p_conversation_id: parsed.data.conversationId,
    p_body: parsed.data.body,
  });
  const row = data?.[0];
  if (error || !row)
    return { status: "error", message: errorMessage(error?.message) };
  return {
    status: "success",
    // The database's own timestamp, so order matches the Realtime copy.
    sent: { id: row.id, body: parsed.data.body, createdAt: row.created_at },
  };
}

/** Marks a conversation read for the caller (unread marks). */
export async function markConversationRead(conversationId: string) {
  const user = await getCurrentUser();
  if (!user) return;
  const id = conversationIdSchema.safeParse(conversationId);
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.rpc("mark_conversation_read", { p_conversation_id: id.data });
}
