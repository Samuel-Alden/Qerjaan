"use server";

import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { safeNextPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "./queries";
import {
  emailLinkSchema,
  emailOnlySchema,
  fieldErrorsFrom,
  signInSchema,
  signUpSchema,
  updatePasswordSchema,
  type FieldErrors,
} from "./schemas";

export type FormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: FieldErrors;
  /** Echoed back so the form keeps the user's input after an error. */
  email?: string;
};

const t = getDictionary().auth;

function str(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Maps Supabase Auth error codes to safe, user-facing Indonesian messages. */
function authErrorMessage(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return t.errors.invalidCredentials;
    case "email_not_confirmed":
      return t.errors.emailNotConfirmed;
    case "weak_password":
      return t.errors.weakPassword;
    case "same_password":
      return t.errors.samePassword;
    case "reauthentication_needed":
    case "reauthentication_not_valid":
      return t.errors.reauthenticationNeeded;
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return t.errors.rateLimited;
    default:
      return t.errors.generic;
  }
}

export async function signUp(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    email: str(formData, "email"),
    password: str(formData, "password"),
    passwordConfirm: str(formData, "passwordConfirm"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: fieldErrorsFrom(parsed.error),
      email: str(formData, "email"),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    return {
      status: "error",
      message: authErrorMessage(error.code),
      email: parsed.data.email,
    };
  }

  // With email confirmations on, Supabase answers the same way for new and
  // already-registered addresses, so this does not reveal who has an account.
  // The address is deliberately not put in the URL (history, logs).
  redirect("/check-email");
}

export async function signIn(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signInSchema.safeParse({
    email: str(formData, "email"),
    password: str(formData, "password"),
    next: str(formData, "next") || undefined,
  });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: fieldErrorsFrom(parsed.error),
      email: str(formData, "email"),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    return {
      status: "error",
      message: authErrorMessage(error.code),
      email: parsed.data.email,
    };
  }

  redirect(safeNextPath(parsed.data.next));
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = emailOnlySchema.safeParse({ email: str(formData, "email") });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: fieldErrorsFrom(parsed.error),
      email: str(formData, "email"),
    };
  }

  const supabase = await createClient();
  // The reset email template links to /auth/confirm?type=recovery.
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
  );
  if (
    error?.code === "over_email_send_rate_limit" ||
    error?.code === "over_request_rate_limit"
  ) {
    return {
      status: "error",
      message: t.errors.rateLimited,
      email: parsed.data.email,
    };
  }

  // Same answer whether or not the address has an account.
  return { status: "success", message: t.forgotPassword.sent };
}

export async function resendConfirmation(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = emailOnlySchema.safeParse({ email: str(formData, "email") });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: fieldErrorsFrom(parsed.error),
      email: str(formData, "email"),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
  });
  if (
    error?.code === "over_email_send_rate_limit" ||
    error?.code === "over_request_rate_limit"
  ) {
    return {
      status: "error",
      message: t.errors.rateLimited,
      email: parsed.data.email,
    };
  }

  return {
    status: "success",
    message: t.checkEmail.resent,
    email: parsed.data.email,
  };
}

export async function updatePassword(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  // Re-verify inside the action: never rely on the page or the proxy alone.
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in?next=%2Faccount%2Fupdate-password");
  }

  const parsed = updatePasswordSchema.safeParse({
    password: str(formData, "password"),
    passwordConfirm: str(formData, "passwordConfirm"),
  });
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error) {
    return { status: "error", message: authErrorMessage(error.code) };
  }

  // A changed password should end every other session (e.g. a stolen cookie).
  await supabase.auth.signOut({ scope: "others" });

  return { status: "success", message: t.updatePassword.updated };
}

/**
 * Completes an email link (confirm sign-up, reset password, confirm email
 * change). Runs only on an explicit POST from the /auth/confirm page, never on
 * GET: that stops link scanners from using up tokens and stops login CSRF
 * (an attacker mailing a victim their own confirmation link).
 */
export async function confirmEmailLink(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = emailLinkSchema.safeParse({
    tokenHash: str(formData, "token_hash"),
    type: str(formData, "type"),
    next: str(formData, "next") || undefined,
  });
  if (!parsed.success) {
    redirect("/auth/error");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    type: parsed.data.type,
    token_hash: parsed.data.tokenHash,
  });
  if (error) {
    redirect(
      parsed.data.type === "recovery"
        ? "/auth/error?reason=recovery"
        : "/auth/error",
    );
  }

  redirect(safeNextPath(parsed.data.next));
}
