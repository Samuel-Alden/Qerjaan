"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/identity/queries";

export type AcceptState = { status: "idle" | "error"; message?: string };

/** Records acceptance of the version the user was shown, then continues. */
export async function acceptLegalTerms(
  _prev: AcceptState,
  formData: FormData,
): Promise<AcceptState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard");
  const t = getDictionary().legal;
  const parsed = z
    .object({ version: z.string().min(1).max(32), agree: z.literal("on") })
    .safeParse({
      version: formData.get("version"),
      agree: formData.get("agree"),
    });
  if (!parsed.success) return { status: "error", message: t.acceptRequired };
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_legal_terms", {
    p_version: parsed.data.version,
  });
  if (error) {
    return {
      status: "error",
      message: error.code === "QJ409" ? t.gate.mismatch : t.gate.failed,
    };
  }
  // The gate lives in the dashboard layout: re-render it, not only the page.
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}
