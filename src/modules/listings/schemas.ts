import { z } from "zod";

export const DELIVERY_MODES = ["physical", "remote", "either"] as const;
export const PRICE_TYPES = ["fixed", "starting", "hourly", "quote"] as const;
export const LISTING_STATUSES = [
  "draft",
  "active",
  "paused",
  "archived",
] as const;

export type DeliveryMode = (typeof DELIVERY_MODES)[number];
export type PriceType = (typeof PRICE_TYPES)[number];
export type ListingStatus = (typeof LISTING_STATUSES)[number];

/** Defaults; the database enforces the values in app_config. */
export const LISTING_PRICE_MIN_IDR = 1_000;
export const LISTING_PRICE_MAX_IDR = 100_000_000;
export const LISTING_MAX_SKILLS = 5;

/**
 * Parses a rupiah amount typed by a person: digits with optional "." or ","
 * thousand separators and an optional "Rp" prefix. No decimals (ADR-10).
 * Returns null for anything else.
 */
export function parseRupiah(input: string): number | null {
  const cleaned = input.trim().replace(/^rp\s*/i, "");
  if (!/^\d{1,3}([.,]\d{3})*$|^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned.replace(/[.,]/g, ""));
  return Number.isSafeInteger(value) ? value : null;
}

const text = (min: number, max: number, code: string) =>
  z
    .string()
    .trim()
    .refine((v) => v.length >= min && v.length <= max, code);

export const listingFormSchema = z
  .object({
    listingId: z.uuid().optional(),
    categoryId: z.uuid("chooseCategory"),
    title: text(5, 100, "invalidTitle"),
    description: text(20, 4000, "invalidDescription"),
    deliveryMode: z.enum(DELIVERY_MODES, "chooseDeliveryMode"),
    priceType: z.enum(PRICE_TYPES, "choosePriceType"),
    price: z.string().trim().optional(),
    leadTime: z
      .string()
      .trim()
      .max(100, "invalidLeadTime")
      .optional()
      .transform((v) => (v ? v : null)),
    skillIds: z
      .array(z.uuid())
      .transform((ids) => [...new Set(ids)])
      .pipe(
        z
          .array(z.uuid())
          .min(1, "invalidSkills")
          .max(LISTING_MAX_SKILLS, "invalidSkills"),
      ),
  })
  .transform((v, ctx) => {
    let priceIdr: number | null = null;
    if (v.priceType === "quote") {
      if (v.price) {
        ctx.addIssue({
          code: "custom",
          path: ["price"],
          message: "priceNotAllowed",
        });
      }
    } else {
      priceIdr = v.price ? parseRupiah(v.price) : null;
      if (
        priceIdr === null ||
        priceIdr < LISTING_PRICE_MIN_IDR ||
        priceIdr > LISTING_PRICE_MAX_IDR
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["price"],
          message: "invalidPrice",
        });
      }
    }
    return {
      listingId: v.listingId,
      categoryId: v.categoryId,
      title: v.title,
      description: v.description,
      deliveryMode: v.deliveryMode,
      priceType: v.priceType,
      leadTime: v.leadTime,
      skillIds: v.skillIds,
      priceIdr,
    };
  });

export type ListingFormInput = z.infer<typeof listingFormSchema>;

export const listingIdSchema = z.uuid();
