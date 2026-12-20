import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type PolicyCategory = {
  name: string;
  status: "restricted" | "prohibited";
};

/** Restricted and prohibited categories (public). */
export async function getPolicyCategories(): Promise<PolicyCategory[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_policy_categories");
  if (error) throw new Error(`get_policy_categories failed: ${error.code}`);
  return (data ?? [])
    .filter((c) => c.policy_status !== "allowed")
    .map((c) => ({
      name: c.name,
      status: c.policy_status as PolicyCategory["status"],
    }));
}

export type LegalStatus = {
  currentVersion: string;
  needsAcceptance: boolean;
};

/** The caller's acceptance status; null before onboarding or signed out. */
export async function getMyLegalStatus(): Promise<LegalStatus | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_legal_status");
  if (error) {
    if (error.code === "42501") return null;
    throw new Error(`get_my_legal_status failed: ${error.code}`);
  }
  const row = data?.[0];
  if (!row) return null;
  return {
    currentVersion: row.current_version,
    needsAcceptance: row.needs_acceptance,
  };
}
