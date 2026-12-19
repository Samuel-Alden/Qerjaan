import { z } from "zod";
import { PRICE_TYPES } from "./schemas";

export const WORK_MODES = ["in_person", "remote"] as const;
export const SORTS = ["newest", "price", "nearest"] as const;
export const WITHIN_KM = [5, 10, 25, 50] as const;
export const DISTANCE_BANDS = ["lte5", "5_10", "10_25", "25_50"] as const;
export type DistanceBand = (typeof DISTANCE_BANDS)[number];

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const optionalUuid = z.preprocess(
  (v) => one(v) || undefined,
  z.uuid().optional(),
);

/** Search filters read from the page URL. Unknown or malformed values are dropped. */
const filtersSchema = z.object({
  category: optionalUuid,
  skill: optionalUuid,
  mode: z.preprocess((v) => one(v) || undefined, z.enum(WORK_MODES).optional()),
  price: z.preprocess(
    (v) => one(v) || undefined,
    z.enum(PRICE_TYPES).optional(),
  ),
  area: optionalUuid,
  within: z.preprocess(
    (v) => (one(v) ? Number(one(v)) : undefined),
    z.union(WITHIN_KM.map((k) => z.literal(k))).optional(),
  ),
  sort: z.preprocess((v) => one(v) || undefined, z.enum(SORTS).optional()),
  cursor: z.preprocess(
    (v) => one(v) || undefined,
    z
      .string()
      .regex(
        /^-?\d{1,15}\|-?\d{1,15}\|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      )
      .optional(),
  ),
});

export type BrowseFilters = z.infer<typeof filtersSchema>;

export function parseBrowseFilters(
  params: Record<string, string | string[] | undefined>,
): { filters: BrowseFilters; invalid: boolean } {
  const result = filtersSchema.safeParse(params);
  if (result.success) return { filters: result.data, invalid: false };
  // Keep the valid fields; drop the ones that failed.
  const filters: Record<string, unknown> = {};
  for (const key of Object.keys(
    filtersSchema.shape,
  ) as (keyof BrowseFilters)[]) {
    const field = filtersSchema.shape[key].safeParse(params[key]);
    if (field.success && field.data !== undefined) filters[key] = field.data;
  }
  return { filters: filters as BrowseFilters, invalid: true };
}

/** URL query string for filters (empty values omitted). */
export function browseQuery(filters: BrowseFilters): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== "")
      q.set(key, String(value));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** The cursor for the page after a result row. */
export function nextCursor(row: {
  sortK1: number;
  sortK2: number;
  id: string;
}): string {
  return `${row.sortK1}|${row.sortK2}|${row.id}`;
}

export function isDistanceBand(v: unknown): v is DistanceBand {
  return DISTANCE_BANDS.includes(v as DistanceBand);
}
