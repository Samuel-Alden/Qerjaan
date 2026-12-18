import { getDictionary } from "@/lib/i18n";

type ErrorKey = keyof ReturnType<typeof getDictionary>["listings"]["errors"];

const DB_ERRORS: Record<string, ErrorKey> = {
  INVALID_TITLE: "invalidTitle",
  INVALID_DESCRIPTION: "invalidDescription",
  INVALID_PRICE: "invalidPrice",
  INVALID_LEAD_TIME: "invalidLeadTime",
  INVALID_SKILLS: "invalidSkills",
  CATEGORY_NOT_AVAILABLE: "categoryNotAvailable",
  PHYSICAL_REQUIRES_AREA: "physicalRequiresArea",
  LISTING_LIMIT_REACHED: "limitReached",
  LISTING_ARCHIVED: "archived",
  INVALID_TRANSITION: "invalidTransition",
  LISTING_NOT_FOUND: "notFound",
  WORKER_NOT_ENABLED: "workerNotEnabled",
  EMAIL_NOT_CONFIRMED: "emailNotConfirmed",
  LISTING_HIDDEN: "hidden",
  RATE_LIMITED: "rateLimited",
};

function isKnownCode(code: string): boolean {
  return Object.hasOwn(DB_ERRORS, code);
}

/** The code if it is a known listing error, otherwise "UNKNOWN" (for URLs). */
export function knownListingErrorCode(
  message: string | null | undefined,
): string {
  return message && isKnownCode(message) ? message : "UNKNOWN";
}

/** Message for a database error code; unknown codes get the generic text. */
export function listingErrorMessage(code: string | null | undefined): string {
  const dict = getDictionary();
  if (code === "PROFILE_NOT_ACTIVE") return dict.profiles.errors.suspended;
  const key = code && isKnownCode(code) ? DB_ERRORS[code] : undefined;
  return key ? dict.listings.errors[key] : dict.auth.errors.generic;
}

export const DONE_CODES = ["saved", "published"] as const;
export type DoneCode = (typeof DONE_CODES)[number];

/** Message for a `?done=` code in the URL, or null for anything unknown. */
export function listingDoneMessage(
  code: string | null | undefined,
): string | null {
  if (!code || !DONE_CODES.includes(code as DoneCode)) return null;
  return getDictionary().listings.messages[code as DoneCode];
}

/** Message for an `?error=` code in the URL, or null when absent or unknown. */
export function listingErrorFromUrl(
  code: string | null | undefined,
): string | null {
  if (!code) return null;
  return isKnownCode(code) || code === "UNKNOWN"
    ? listingErrorMessage(code)
    : null;
}
