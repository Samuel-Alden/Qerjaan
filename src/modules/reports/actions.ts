"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { MULTI_LINE_FORBIDDEN } from "@/modules/gigs/schemas";
import { getCurrentUser } from "@/modules/identity/queries";
import { REPORT_CATEGORIES, REPORT_TARGETS } from "./schemas";

export type ReportState = {
  status: "idle" | "error" | "success";
  message?: string;
};

const reportSchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.uuid(),
  category: z.enum(REPORT_CATEGORIES),
  description: z
    .string()
    .trim()
    .max(2000)
    .refine((v) => !MULTI_LINE_FORBIDDEN.test(v))
    .transform((v) => (v === "" ? null : v)),
});

export async function reportContent(
  _prev: ReportState,
  formData: FormData,
): Promise<ReportState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const t = getDictionary().reports;
  const parsed = reportSchema.safeParse({
    targetType: formData.get("targetType"),
    targetId: formData.get("targetId"),
    category: formData.get("category"),
    description: formData.get("description") ?? "",
  });
  if (!parsed.success) return { status: "error", message: t.errors.invalid };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_report", {
    p_target_type: d.targetType,
    p_target_id: d.targetId,
    p_category: d.category,
    p_description: d.description as unknown as string,
  });
  if (error) {
    return {
      status: "error",
      message:
        error.message === "RATE_LIMITED"
          ? t.errors.rateLimited
          : error.message === "TARGET_NOT_FOUND"
            ? t.errors.notFound
            : t.errors.invalid,
    };
  }
  return { status: "success", message: t.sent };
}
