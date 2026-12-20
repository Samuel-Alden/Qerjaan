import { z } from "zod";
import { getDictionary } from "@/lib/i18n";
import { INDONESIAN_TIMEZONES } from "@/lib/time";

const e = getDictionary().profiles.errors;

/** HTML checkboxes submit "on" when ticked and nothing otherwise. */
const checkbox = z
  .union([z.literal("on"), z.literal("")])
  .optional()
  .transform((v) => v === "on");

// Mirrors the database check: trimmed, 2-80 characters.
export const displayNameSchema = z
  .string()
  .trim()
  .min(2, e.displayNameLength)
  .max(80, e.displayNameLength);

export const timezoneSchema = z.enum(INDONESIAN_TIMEZONES, {
  error: e.timezoneInvalid,
});

export const onboardingSchema = z.object({
  accountType: z.enum(["individual", "business"], {
    error: e.accountTypeRequired,
  }),
  displayName: displayNameSchema,
  timezone: timezoneSchema,
  // 18+ attestation is mandatory (PRD §3.3, OQ-11).
  ageAttested: z.literal("on", { error: e.ageAttestationRequired }),
  // M19: Terms and Privacy Notice (version recorded after onboarding).
  termsAccepted: z.literal("on", {
    error: getDictionary().legal.acceptRequired,
  }),
  isClientEnabled: checkbox,
  isWorkerEnabled: checkbox,
});

export const profileEditSchema = z.object({
  displayName: displayNameSchema,
  bio: z
    .string()
    .trim()
    .max(2000, e.bioTooLong)
    .transform((v) => (v === "" ? null : v)),
  timezone: timezoneSchema,
  isClientEnabled: checkbox,
  isWorkerEnabled: checkbox,
});

export const profileIdSchema = z.uuid();
