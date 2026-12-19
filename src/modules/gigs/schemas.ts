import { z } from "zod";
import { localInputToUtc, type IndonesianTimezone } from "@/lib/time";
import { parseRupiah } from "@/modules/listings/schemas";

export const GIG_DELIVERY_MODES = ["physical", "remote"] as const;
export const BUDGET_TYPES = ["fixed", "range", "negotiable"] as const;
export const SCHEDULE_TYPES = ["at", "window", "deadline", "flexible"] as const;
export const GIG_STATUSES = [
  "draft",
  "open",
  "filled",
  "cancelled",
  "expired",
] as const;
export const CANCEL_REASONS = [
  "no_longer_needed",
  "found_someone",
  "changed_plans",
  "other",
] as const;
export const SEARCH_RADII_KM = [5, 10, 25, 50] as const;

export type GigDeliveryMode = (typeof GIG_DELIVERY_MODES)[number];
export type BudgetType = (typeof BUDGET_TYPES)[number];
export type ScheduleType = (typeof SCHEDULE_TYPES)[number];
export type GigStatus = (typeof GIG_STATUSES)[number];
export type CancelReason = (typeof CANCEL_REASONS)[number];

/** Defaults; the database enforces the values in app_config. */
export const GIG_BUDGET_MIN_IDR = 1_000;
export const GIG_BUDGET_MAX_IDR = 100_000_000;
export const GIG_MAX_SKILLS = 5;

// The same characters the database rejects: control, zero-width and
// text-direction characters (look-alike or spoofed text). Multi-line fields
// may contain line breaks and tabs.
const SINGLE_LINE_FORBIDDEN =
  /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;
export const MULTI_LINE_FORBIDDEN =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;

const text = (
  min: number,
  max: number,
  code: string,
  forbidden = SINGLE_LINE_FORBIDDEN,
) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v.length >= min && v.length <= max && !forbidden.test(v),
      code,
    );

const optionalText = (max: number, code: string, forbidden: RegExp) =>
  z
    .string()
    .trim()
    .refine((v) => v.length <= max && !forbidden.test(v), code)
    .optional()
    .transform((v) => (v ? v : null));

/** Raw form fields (strings, as posted). */
const gigFormFields = z.object({
  gigId: z.uuid().optional(),
  categoryId: z.uuid("chooseCategory"),
  title: text(5, 100, "invalidTitle"),
  description: text(20, 4000, "invalidDescription", MULTI_LINE_FORBIDDEN),
  deliverables: optionalText(2000, "invalidDeliverables", MULTI_LINE_FORBIDDEN),
  deliveryMode: z.enum(GIG_DELIVERY_MODES, "chooseDeliveryMode"),
  budgetType: z.enum(BUDGET_TYPES, "chooseBudgetType"),
  budgetAmount: z.string().trim().optional(),
  budgetMin: z.string().trim().optional(),
  budgetMax: z.string().trim().optional(),
  budgetStrict: z.string().optional(),
  scheduleType: z.enum(SCHEDULE_TYPES, "chooseScheduleType"),
  startsAt: z.string().trim().optional(),
  endsAt: z.string().trim().optional(),
  deadlineAt: z.string().trim().optional(),
  areaId: z.string().trim().optional(),
  radiusKm: z.string().trim().optional(),
  address: optionalText(300, "invalidAddress", SINGLE_LINE_FORBIDDEN),
  skillIds: z
    .array(z.uuid())
    .transform((ids) => [...new Set(ids)])
    .pipe(
      z
        .array(z.uuid())
        .min(1, "invalidSkills")
        .max(GIG_MAX_SKILLS, "invalidSkills"),
    ),
});

export type GigFormValues = z.input<typeof gigFormFields>;

const budgetOk = (n: number | null): n is number =>
  n !== null && n >= GIG_BUDGET_MIN_IDR && n <= GIG_BUDGET_MAX_IDR;

/**
 * Validates the gig form and converts it to the save_gig arguments. Dates are
 * read as wall time in the client's timezone and stored in UTC (ADR-12).
 * Whether dates lie in the future is checked when publishing (database).
 */
export function gigFormSchema(tz: IndonesianTimezone) {
  return gigFormFields.transform((v, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });

    // Budget.
    let budgetMin: number | null = null;
    let budgetMax: number | null = null;
    if (v.budgetType === "fixed") {
      const amount = v.budgetAmount ? parseRupiah(v.budgetAmount) : null;
      if (budgetOk(amount)) budgetMin = budgetMax = amount;
      else issue("budgetAmount", "invalidBudget");
    } else if (v.budgetType === "range") {
      budgetMin = v.budgetMin ? parseRupiah(v.budgetMin) : null;
      budgetMax = v.budgetMax ? parseRupiah(v.budgetMax) : null;
      if (!budgetOk(budgetMin)) issue("budgetMin", "invalidBudget");
      if (!budgetOk(budgetMax)) issue("budgetMax", "invalidBudget");
      else if (budgetOk(budgetMin) && budgetMin >= budgetMax)
        issue("budgetMax", "invalidBudgetRange");
    }
    const budgetIsStrict =
      v.budgetStrict === "on" && v.budgetType !== "negotiable";

    // Schedule.
    const date = (field: "startsAt" | "endsAt" | "deadlineAt") => {
      const raw = v[field];
      const utc = raw ? localInputToUtc(raw, tz) : null;
      if (!utc) issue(field, "invalidDate");
      return utc;
    };
    let startsAt: string | null = null;
    let endsAt: string | null = null;
    let deadlineAt: string | null = null;
    if (v.scheduleType === "at") startsAt = date("startsAt");
    if (v.scheduleType === "window") {
      startsAt = date("startsAt");
      endsAt = date("endsAt");
      if (startsAt && endsAt && endsAt <= startsAt)
        issue("endsAt", "invalidWindow");
    }
    if (v.scheduleType === "deadline") deadlineAt = date("deadlineAt");

    // Location: in-person only. A draft may leave the area empty.
    let areaId: string | null = null;
    let searchRadiusM: number | null = null;
    let address: string | null = null;
    if (v.deliveryMode === "physical") {
      if (v.areaId) {
        if (!z.uuid().safeParse(v.areaId).success)
          issue("areaId", "chooseArea");
        else areaId = v.areaId;
        const km = Number(v.radiusKm);
        if (!(SEARCH_RADII_KM as readonly number[]).includes(km))
          issue("radiusKm", "chooseRadius");
        else searchRadiusM = km * 1000;
      }
      address = v.address;
      if (address && !areaId) issue("areaId", "chooseArea");
    }

    return {
      gigId: v.gigId,
      categoryId: v.categoryId,
      title: v.title,
      description: v.description,
      deliverables: v.deliverables,
      deliveryMode: v.deliveryMode,
      budgetType: v.budgetType,
      budgetMin,
      budgetMax,
      budgetIsStrict,
      scheduleType: v.scheduleType,
      startsAt,
      endsAt,
      deadlineAt,
      areaId,
      searchRadiusM,
      address,
      skillIds: v.skillIds,
    };
  });
}

export type GigFormInput = z.output<ReturnType<typeof gigFormSchema>>;

export const gigIdSchema = z.uuid();
export const cancelReasonSchema = z.enum(CANCEL_REASONS).optional();
