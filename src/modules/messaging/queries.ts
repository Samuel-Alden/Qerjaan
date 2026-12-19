import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { InvitationStatus } from "@/modules/invitations/schemas";

export type ConversationSummary = {
  id: string;
  invitationId: string;
  gigId: string;
  gigTitle: string;
  myRole: "client" | "worker";
  otherProfileId: string;
  /** Null when the other profile is no longer active. */
  otherName: string | null;
  otherAvatarPath: string | null;
  invitationStatus: InvitationStatus;
  isOpen: boolean;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  isUnread: boolean;
};

export type ChatMessage = {
  id: string;
  senderProfileId: string;
  body: string;
  createdAt: string;
};

type Row = {
  id: string;
  invitation_id: string;
  gig_id: string;
  gig_title: string;
  my_role: string;
  other_profile_id: string;
  other_display_name: string | null;
  other_avatar_path: string | null;
  invitation_status: InvitationStatus;
  is_open: boolean;
  last_message_at: string | null;
  last_message_preview: string | null;
  is_unread: boolean;
};

function toSummary(r: Row): ConversationSummary {
  return {
    id: r.id,
    invitationId: r.invitation_id,
    gigId: r.gig_id,
    gigTitle: r.gig_title,
    myRole: r.my_role === "client" ? "client" : "worker",
    otherProfileId: r.other_profile_id,
    otherName: r.other_display_name ?? null,
    otherAvatarPath: r.other_avatar_path ?? null,
    invitationStatus: r.invitation_status,
    isOpen: r.is_open,
    lastMessageAt: r.last_message_at ?? null,
    lastMessagePreview: r.last_message_preview ?? null,
    isUnread: r.is_unread,
  };
}

/** The caller's conversations, newest activity first (blocked pairs left out). */
export async function getMyConversations(): Promise<ConversationSummary[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_conversations");
  if (error) throw new Error(`get_my_conversations failed: ${error.code}`);
  return ((data ?? []) as Row[]).map(toSummary);
}

/** One of the caller's conversations, or null. */
export async function getConversation(
  id: string,
): Promise<ConversationSummary | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_conversations", {
    p_conversation_id: id,
  });
  if (error) throw new Error(`get_my_conversations failed: ${error.code}`);
  const r = (data as Row[] | null)?.[0];
  return r ? toSummary(r) : null;
}

/** The latest messages of a conversation the caller may read (RLS), oldest first. */
export async function getMessages(
  conversationId: string,
  limit = 200,
): Promise<ChatMessage[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .select("id, sender_profile_id, body, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`messages failed: ${error.code}`);
  return (data ?? [])
    .map((m) => ({
      id: m.id,
      senderProfileId: m.sender_profile_id,
      body: m.body,
      createdAt: m.created_at,
    }))
    .reverse();
}

/** Conversation ids for invitations the caller takes part in (RLS). */
export async function getConversationIdsByInvitation(
  invitationIds: string[],
): Promise<Map<string, string>> {
  if (invitationIds.length === 0) return new Map();
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .select("id, invitation_id")
    .in("invitation_id", invitationIds);
  if (error) throw new Error(`conversations failed: ${error.code}`);
  return new Map((data ?? []).map((c) => [c.invitation_id, c.id]));
}
