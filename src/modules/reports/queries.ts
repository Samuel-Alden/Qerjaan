import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type MyReport = {
  id: string;
  targetType: string;
  category: string;
  status: "open" | "in_review" | "actioned" | "dismissed";
  createdAt: string;
};

/** The caller's own reports (status only; no moderator details). */
export async function getMyReports(): Promise<MyReport[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_reports");
  if (error) throw new Error(`get_my_reports failed: ${error.code}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    targetType: r.target_type,
    category: r.category,
    status: r.status,
    createdAt: r.created_at,
  }));
}
