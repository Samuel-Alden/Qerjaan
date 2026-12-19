import { getDictionary } from "@/lib/i18n";

type ErrorKey = keyof ReturnType<typeof getDictionary>["gigs"]["errors"];

const DB_ERRORS: Record<string, ErrorKey> = {
  INVALID_TITLE: "invalidTitle",
  INVALID_DESCRIPTION: "invalidDescription",
  INVALID_DELIVERABLES: "invalidDeliverables",
  INVALID_BUDGET: "invalidBudget",
  INVALID_SCHEDULE: "invalidSchedule",
  SCHEDULE_IN_PAST: "scheduleInPast",
  SCHEDULE_TOO_FAR: "scheduleTooFar",
  GIG_DRAFT_LIMIT_REACHED: "draftLimitReached",
  INVALID_SKILLS: "invalidSkills",
  CATEGORY_NOT_AVAILABLE: "categoryNotAvailable",
  INVALID_LOCATION: "invalidLocation",
  INVALID_ADDRESS: "invalidAddress",
  PHYSICAL_REQUIRES_LOCATION: "physicalRequiresLocation",
  GIG_LIMIT_REACHED: "limitReached",
  GIG_CLOSED: "closed",
  GIG_EXPIRED: "expired",
  GIG_LOCKED: "locked",
  INVALID_TRANSITION: "invalidTransition",
  INVALID_CANCEL_REASON: "invalidCancelReason",
  GIG_NOT_FOUND: "notFound",
  CLIENT_NOT_ENABLED: "clientNotEnabled",
  EMAIL_NOT_CONFIRMED: "emailNotConfirmed",
  RATE_LIMITED: "rateLimited",
};

function isKnownCode(code: string): boolean {
  return Object.hasOwn(DB_ERRORS, code);
}

/** The code if it is a known gig error, otherwise "UNKNOWN" (for URLs). */
export function knownGigErrorCode(message: string | null | undefined): string {
  return message && isKnownCode(message) ? message : "UNKNOWN";
}

/** Message for a database error code; unknown codes get the generic text. */
export function gigErrorMessage(code: string | null | undefined): string {
  const dict = getDictionary();
  if (code === "PROFILE_NOT_ACTIVE") return dict.profiles.errors.suspended;
  const key = code && isKnownCode(code) ? DB_ERRORS[code] : undefined;
  return key ? dict.gigs.errors[key] : dict.auth.errors.generic;
}

/** Confirmation for `?done=` after a redirect; unknown values show nothing. */
export function gigDoneMessage(done: unknown): string | undefined {
  const m = getDictionary().gigs.messages;
  switch (done) {
    case "saved":
      return m.saved;
    case "updated":
      return m.updated;
    case "published":
      return m.published;
    case "publishedInvited":
      return m.publishedInvited;
    case "deleted":
      return m.deleted;
    default:
      return undefined;
  }
}

/** Message for an `?error=` code in the URL; anything unknown shows nothing. */
export function gigErrorFromUrl(
  code: string | null | undefined,
): string | null {
  if (!code) return null;
  if (!(isKnownCode(code) || code === "UNKNOWN")) return null;
  return `${getDictionary().gigs.messages.notPublished} ${gigErrorMessage(code)}`;
}
