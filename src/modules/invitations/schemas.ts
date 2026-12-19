import { z } from "zod";
import {
  GIG_BUDGET_MAX_IDR,
  GIG_BUDGET_MIN_IDR,
  MULTI_LINE_FORBIDDEN,
} from "@/modules/gigs/schemas";
import { parseRupiah } from "@/modules/listings/schemas";

export const INVITATION_STATUSES = [
  "pending",
  "accepted",
  "declined",
  "expired",
  "withdrawn",
  "closed",
  "converted",
  "abandoned",
] as const;
export const DECLINE_REASONS = [
  "too_far",
  "not_available",
  "price_too_low",
  "not_my_skill",
  "other",
] as const;

export type InvitationStatus = (typeof INVITATION_STATUSES)[number];
export type DeclineReason = (typeof DECLINE_REASONS)[number];

export const NOTE_MAX = 500;

/** The invite form. The database re-checks everything (ADR-3). */
export const inviteSchema = z.object({
  gigId: z.uuid(),
  workerProfileId: z.uuid(),
  listingId: z.uuid().optional(),
  note: z
    .string()
    .trim()
    .max(NOTE_MAX, "invalidNote")
    .refine((v) => !MULTI_LINE_FORBIDDEN.test(v), "invalidNote")
    .transform((v) => (v === "" ? null : v)),
  price: z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") return null;
      const n = parseRupiah(v);
      if (n === null || n < GIG_BUDGET_MIN_IDR || n > GIG_BUDGET_MAX_IDR) {
        ctx.addIssue({ code: "custom", message: "invalidPrice" });
        return z.NEVER;
      }
      return n;
    }),
});

export const invitationIdSchema = z.uuid();

export const respondSchema = z
  .object({
    invitationId: z.uuid(),
    accept: z.enum(["yes", "no"]).transform((v) => v === "yes"),
    reason: z.enum(DECLINE_REASONS).optional(),
  })
  .refine((v) => !(v.accept && v.reason), { path: ["reason"] });
