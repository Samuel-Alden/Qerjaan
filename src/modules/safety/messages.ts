import { getDictionary } from "@/lib/i18n";

type ErrorKey = keyof ReturnType<typeof getDictionary>["safety"]["errors"];

const DB_ERRORS: Record<string, ErrorKey> = {
  CANNOT_BLOCK_SELF: "cannotBlockSelf",
  PROFILE_NOT_FOUND: "notFound",
  BLOCK_LIMIT_REACHED: "limitReached",
  RATE_LIMITED: "rateLimited",
};

/** Message for a database error code; unknown codes get the generic text. */
export function safetyErrorMessage(code: string | null | undefined): string {
  const dict = getDictionary();
  if (code === "PROFILE_NOT_ACTIVE") return dict.profiles.errors.suspended;
  const key = code && Object.hasOwn(DB_ERRORS, code) ? DB_ERRORS[code] : null;
  return key ? dict.safety.errors[key] : dict.auth.errors.generic;
}
