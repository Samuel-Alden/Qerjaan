import "server-only";
import { connection } from "next/server";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type MyBlock =
  Database["public"]["Functions"]["get_my_blocks"]["Returns"][number];

/** Profiles the signed-in user has blocked, newest first. */
export async function getMyBlocks(): Promise<MyBlock[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_blocks");
  if (error) throw new Error(`get_my_blocks failed: ${error.code}`);
  return data ?? [];
}
