import { z } from "zod";
import { getDictionary } from "@/lib/i18n";

const e = getDictionary().auth.errors;

// Mirrors supabase/config.jsonc: minimum_password_length 8,
// password_requirements "letters_digits". bcrypt ignores bytes past 72.
export const passwordSchema = z
  .string()
  .min(8, e.passwordTooShort)
  .max(72, e.passwordTooLong)
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), {
    message: e.passwordNeedsLetterAndDigit,
  });

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, e.invalidEmail)
  .pipe(z.email(e.invalidEmail));

export const signUpSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    passwordConfirm: z.string(),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    message: e.passwordMismatch,
    path: ["passwordConfirm"],
  });

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, e.passwordRequired).max(72, e.passwordTooLong),
  next: z.string().optional(),
});

export const emailOnlySchema = z.object({ email: emailSchema });

export const updatePasswordSchema = z
  .object({
    password: passwordSchema,
    passwordConfirm: z.string(),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    message: e.passwordMismatch,
    path: ["passwordConfirm"],
  });

export type FieldErrors = Partial<Record<string, string>>;

/** First error message per field, for display next to inputs. */
export function fieldErrorsFrom(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

/** Link types our email templates produce. Others (invite, magiclink) are refused. */
export const EMAIL_LINK_TYPES = ["email", "recovery", "email_change"] as const;

export const emailLinkSchema = z.object({
  tokenHash: z
    .string()
    .min(1)
    .max(512)
    .regex(/^[A-Za-z0-9_-]+$/),
  type: z.enum(EMAIL_LINK_TYPES),
  next: z.string().max(2048).optional(),
});
