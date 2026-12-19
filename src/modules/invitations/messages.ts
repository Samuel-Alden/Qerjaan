import { getDictionary, interpolate } from "@/lib/i18n";

/** Maximum active invitations per gig (OQ-3); mirrors app_config. */
export const MAX_ACTIVE_INVITATIONS = 3;

/** Maps an RPC error code to a user message. Unknown codes are generic. */
export function invitationErrorMessage(
  code: string | null | undefined,
): string {
  const dict = getDictionary();
  const e = dict.invitations.errors;
  switch (code) {
    case "INVITATION_EXISTS":
      return e.exists;
    case "INVITATION_COOLDOWN":
      return e.cooldown;
    case "INVITATION_LIMIT_REACHED":
      return interpolate(e.limitReached, { max: MAX_ACTIVE_INVITATIONS });
    case "WORKER_NOT_ELIGIBLE":
      return e.notEligible;
    case "GIG_NOT_OPEN":
      return e.gigNotOpen;
    case "invalidNote":
    case "INVALID_NOTE":
      return e.invalidNote;
    case "invalidPrice":
    case "INVALID_PRICE":
      return e.invalidPrice;
    case "INVALID_LISTING":
      return e.invalidListing;
    case "INVITATION_EXPIRED":
      return e.expired;
    case "INVALID_TRANSITION":
      return e.invalidTransition;
    case "INVITATION_NOT_FOUND":
    case "GIG_NOT_FOUND":
      return e.notFound;
    case "RATE_LIMITED":
      return e.rateLimited;
    case "CLIENT_NOT_ENABLED":
      return dict.gigs.errors.clientNotEnabled;
    case "PROFILE_NOT_ACTIVE":
      return dict.profiles.errors.suspended;
    default:
      return dict.auth.errors.generic;
  }
}

const KNOWN = new Set([
  "INVITATION_EXISTS",
  "INVITATION_COOLDOWN",
  "INVITATION_LIMIT_REACHED",
  "WORKER_NOT_ELIGIBLE",
  "GIG_NOT_OPEN",
  "INVALID_LISTING",
  "RATE_LIMITED",
]);

/** Only known codes travel in a URL; anything else becomes "UNKNOWN". */
export function knownInviteErrorCode(code: string | null | undefined): string {
  return code && KNOWN.has(code) ? code : "UNKNOWN";
}
