import { getDictionary } from "@/lib/i18n";

const CODES: Record<
  string,
  keyof ReturnType<typeof getDictionary>["agreements"]["errors"]
> = {
  TERMS_OUTDATED: "outdated",
  TERMS_EXPIRED: "expired",
  ALREADY_CONFIRMED: "alreadyConfirmed",
  INVALID_TRANSITION: "invalidTransition",
  GIG_NOT_OPEN: "gigNotOpen",
  INVITATION_NOT_FOUND: "notFound",
  INVALID_SCOPE: "invalidScope",
  invalidScope: "invalidScope",
  INVALID_DELIVERABLES: "invalidDeliverables",
  invalidDeliverables: "invalidDeliverables",
  INVALID_PRICE: "invalidPrice",
  invalidPrice: "invalidPrice",
  INVALID_HOURS: "invalidHours",
  invalidHours: "invalidHours",
  INVALID_DUE_DATE: "invalidDueDate",
  invalidDueDate: "invalidDueDate",
  INVALID_PAYMENT_NOTE: "invalidPayment",
  invalidPayment: "invalidPayment",
  RATE_LIMITED: "rateLimited",
};

/** Maps an RPC or validation code to a message; unknown codes are generic. */
export function agreementErrorMessage(code: string | null | undefined): string {
  const dict = getDictionary();
  const key = code ? CODES[code] : undefined;
  if (key) return dict.agreements.errors[key];
  if (code === "PROFILE_NOT_ACTIVE") return dict.profiles.errors.suspended;
  return dict.auth.errors.generic;
}
