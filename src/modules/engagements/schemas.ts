import { z } from "zod";
import {
  GIG_BUDGET_MAX_IDR,
  GIG_BUDGET_MIN_IDR,
  MULTI_LINE_FORBIDDEN,
} from "@/modules/gigs/schemas";
import { parseRupiah } from "@/modules/listings/schemas";
import { type IndonesianTimezone, localInputToUtc } from "@/lib/time";
import { CANCEL_REASONS } from "./domain/transitions";

export const AGREEMENT_PRICE_TYPES = ["fixed", "hourly"] as const;
export type AgreementPriceType = (typeof AGREEMENT_PRICE_TYPES)[number];
export const MAX_ESTIMATED_HOURS = 1000;

const optionalText = (max: number, code: string) =>
  z
    .string()
    .trim()
    .max(max, code)
    .refine((v) => !MULTI_LINE_FORBIDDEN.test(v), code)
    .transform((v) => (v === "" ? null : v));

/** The terms form. The database re-checks everything (ADR-3). */
export function termsFormSchema(tz: IndonesianTimezone) {
  return z
    .object({
      invitationId: z.uuid(),
      scope: z
        .string()
        .trim()
        .min(20, "invalidScope")
        .max(4000, "invalidScope")
        .refine((v) => !MULTI_LINE_FORBIDDEN.test(v), "invalidScope"),
      deliverables: optionalText(2000, "invalidDeliverables"),
      priceType: z.enum(AGREEMENT_PRICE_TYPES, { message: "invalidPrice" }),
      price: z.string().trim(),
      hours: z.string().trim(),
      dueAt: z.string().trim(),
      payment: optionalText(500, "invalidPayment"),
    })
    .transform((v, ctx) => {
      const price = parseRupiah(v.price);
      if (
        price === null ||
        price < GIG_BUDGET_MIN_IDR ||
        price > GIG_BUDGET_MAX_IDR
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["price"],
          message: "invalidPrice",
        });
        return z.NEVER;
      }
      let hours: number | null = null;
      if (v.priceType === "hourly") {
        hours = /^\d+$/.test(v.hours) ? Number(v.hours) : NaN;
        if (
          !Number.isInteger(hours) ||
          hours < 1 ||
          hours > MAX_ESTIMATED_HOURS
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["hours"],
            message: "invalidHours",
          });
          return z.NEVER;
        }
        if (price * hours > GIG_BUDGET_MAX_IDR) {
          ctx.addIssue({
            code: "custom",
            path: ["price"],
            message: "invalidPrice",
          });
          return z.NEVER;
        }
      }
      const dueAt = localInputToUtc(v.dueAt, tz);
      if (!dueAt) {
        ctx.addIssue({
          code: "custom",
          path: ["dueAt"],
          message: "invalidDueDate",
        });
        return z.NEVER;
      }
      return {
        invitationId: v.invitationId,
        scope: v.scope,
        deliverables: v.deliverables,
        priceType: v.priceType,
        priceIdr: price,
        estimatedHours: hours,
        dueAt,
        payment: v.payment,
      };
    });
}

export const confirmTermsSchema = z.object({
  invitationId: z.uuid(),
  version: z.coerce.number().int().min(1),
});

export const engagementIdSchema = z.uuid();

export const transitionSchema = z
  .object({
    engagementId: z.uuid(),
    action: z.enum([
      "start",
      "submit_completion",
      "confirm_completion",
      "request_changes",
      "cancel",
    ]),
    reason: z.enum(CANCEL_REASONS).optional(),
    note: z
      .string()
      .trim()
      .max(500)
      .refine((v) => !MULTI_LINE_FORBIDDEN.test(v))
      .transform((v) => (v === "" ? null : v)),
  })
  .refine((v) => v.action !== "cancel" || v.reason !== undefined, {
    path: ["reason"],
  });
