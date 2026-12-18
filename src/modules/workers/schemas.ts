import { z } from "zod";

/** Travel radii offered (PRD §8): 5, 10, 25 and 50 km, stored in metres. */
export const TRAVEL_RADII_M = [5000, 10000, 25000, 50000] as const;
export const DEFAULT_TRAVEL_RADIUS_M = 10000;

const checkbox = z
  .literal("on")
  .optional()
  .transform((v) => v === "on");

export const workerSettingsSchema = z.object({
  isAvailable: checkbox,
  acceptsPhysical: checkbox,
  acceptsRemote: checkbox,
});

export const serviceAreaSchema = z.object({
  areaId: z.uuid(),
  travelRadiusM: z.coerce
    .number()
    .int()
    .refine((v) => (TRAVEL_RADII_M as readonly number[]).includes(v)),
});

/** Coordinates from the browser, used once to find the nearest area. */
export const positionSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

/**
 * Rounds a coordinate to 2 decimals (about 1 km), enough to pick a
 * neighbourhood. Applied in the browser before sending and again on the
 * server, so a precise position never travels or reaches any log.
 */
export function coarsen(value: number): number {
  return Math.round(value * 100) / 100;
}
