"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/identity/queries";

const idsSchema = z.array(z.uuid()).max(100);

/** Marks the caller's notifications read: the given ids, or all. */
export async function markNotificationsRead(ids?: string[]): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const parsed = ids === undefined ? null : idsSchema.safeParse(ids);
  if (parsed && !parsed.success) return;
  const supabase = await createClient();
  await supabase.rpc("mark_notifications_read", {
    p_ids: (parsed ? parsed.data : null) as unknown as string[],
  });
  revalidatePath("/dashboard/notifications");
}

export async function markAllNotificationsRead(): Promise<void> {
  await markNotificationsRead();
}

/** The unread count for the bell (re-fetched on each live event). */
export async function getUnreadNotificationCount(): Promise<number> {
  const user = await getCurrentUser();
  if (!user) return 0;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("count_my_unread_notifications");
  return error ? 0 : (data ?? 0);
}
