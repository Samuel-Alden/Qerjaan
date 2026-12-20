import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { NotificationType } from "./links";

export type NotificationItem = {
  id: string;
  type: NotificationType;
  invitationId: string | null;
  engagementId: string | null;
  gigId: string | null;
  gigTitle: string;
  otherName: string | null;
  isRead: boolean;
  createdAt: string;
};

export async function getMyNotifications(): Promise<NotificationItem[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_notifications", {
    p_limit: 50,
  });
  if (error) throw new Error(`get_my_notifications failed: ${error.code}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    type: r.type,
    invitationId: r.invitation_id ?? null,
    engagementId: r.engagement_id ?? null,
    gigId: r.gig_id ?? null,
    gigTitle: r.gig_title,
    otherName: r.other_display_name ?? null,
    isRead: r.is_read,
    createdAt: r.created_at,
  }));
}

/** Unread count for the bell; 0 when the caller has no active profile. */
export async function countMyUnreadNotifications(): Promise<number> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("count_my_unread_notifications");
  if (error) return 0;
  return data ?? 0;
}
