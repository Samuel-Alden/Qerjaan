"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import {
  requestPasswordReset,
  resendConfirmation,
  signIn,
  signUp,
  updatePassword,
  type FormState,
} from "../actions";
import { Turnstile } from "./turnstile";

const t = getDictionary().auth;
const initial: FormState = { status: "idle" };

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, initial);
  const [token, setToken] = useState("");
  const formId = useId();
  return (
    <div className="grid gap-4">
      <form id={formId} action={action} className="grid gap-4" noValidate>
        <FormMessage status={state.status} message={state.message} />
        <FormField
          id="email"
          label={t.fields.email}
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          error={state.fieldErrors?.email}
        />
        <FormField
          id="password"
          label={t.fields.password}
          type="password"
          autoComplete="new-password"
          required
          hint={t.fields.passwordHint}
          error={state.fieldErrors?.password}
        />
        <FormField
          id="passwordConfirm"
          label={t.fields.passwordConfirm}
          type="password"
          autoComplete="new-password"
          required
          error={state.fieldErrors?.passwordConfirm}
        />
        <input type="hidden" name="captchaToken" value={token} readOnly />
      </form>
      <Turnstile onToken={setToken} resetKey={state} />
      <Button type="submit" form={formId} disabled={pending || !token}>
        {t.signUp.submit}
      </Button>
    </div>
  );
}

export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, initial);
  const [token, setToken] = useState("");
  const formId = useId();
  return (
    <div className="grid gap-4">
      <form id={formId} action={action} className="grid gap-4" noValidate>
        <FormMessage status={state.status} message={state.message} />
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <FormField
          id="email"
          label={t.fields.email}
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          error={state.fieldErrors?.email}
        />
        <FormField
          id="password"
          label={t.fields.password}
          type="password"
          autoComplete="current-password"
          required
          error={state.fieldErrors?.password}
        />
        <div className="flex justify-end text-sm">
          <Link
            href="/forgot-password"
            className="underline underline-offset-4"
          >
            {t.signIn.forgotPassword}
          </Link>
        </div>
        <input type="hidden" name="captchaToken" value={token} readOnly />
      </form>
      <Turnstile onToken={setToken} resetKey={state} />
      <Button type="submit" form={formId} disabled={pending || !token}>
        {t.signIn.submit}
      </Button>
    </div>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(
    requestPasswordReset,
    initial,
  );
  const [token, setToken] = useState("");
  const formId = useId();
  return (
    <div className="grid gap-4">
      <form id={formId} action={action} className="grid gap-4" noValidate>
        <FormMessage status={state.status} message={state.message} />
        <FormField
          id="email"
          label={t.fields.email}
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          error={state.fieldErrors?.email}
        />
        <input type="hidden" name="captchaToken" value={token} readOnly />
      </form>
      <Turnstile onToken={setToken} resetKey={state} />
      <Button type="submit" form={formId} disabled={pending || !token}>
        {t.forgotPassword.submit}
      </Button>
    </div>
  );
}

export function ResendConfirmationForm() {
  const [state, action, pending] = useActionState(resendConfirmation, initial);
  const [token, setToken] = useState("");
  const formId = useId();
  return (
    <div className="grid gap-4">
      <form id={formId} action={action} className="grid gap-4" noValidate>
        <FormMessage status={state.status} message={state.message} />
        <FormField
          id="email"
          label={t.fields.email}
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          error={state.fieldErrors?.email}
        />
        <input type="hidden" name="captchaToken" value={token} readOnly />
      </form>
      <Turnstile onToken={setToken} resetKey={state} />
      <Button
        type="submit"
        form={formId}
        variant="outline"
        disabled={pending || !token}
      >
        {t.checkEmail.resend}
      </Button>
    </div>
  );
}

export function UpdatePasswordForm({
  needsCurrent,
}: {
  /** False right after a reset link: the old password is what was lost. */
  needsCurrent: boolean;
}) {
  const [state, action, pending] = useActionState(updatePassword, initial);
  const [token, setToken] = useState("");
  const formId = useId();
  return (
    <div className="grid gap-4">
      <form id={formId} action={action} className="grid gap-4" noValidate>
        <FormMessage status={state.status} message={state.message} />
        {needsCurrent ? (
          <FormField
            id="currentPassword"
            label={t.fields.currentPassword}
            type="password"
            autoComplete="current-password"
            required
            error={state.fieldErrors?.currentPassword}
          />
        ) : null}
        <FormField
          id="password"
          label={t.fields.newPassword}
          type="password"
          autoComplete="new-password"
          required
          hint={t.fields.passwordHint}
          error={state.fieldErrors?.password}
        />
        <FormField
          id="passwordConfirm"
          label={t.fields.passwordConfirm}
          type="password"
          autoComplete="new-password"
          required
          error={state.fieldErrors?.passwordConfirm}
        />
        <input type="hidden" name="captchaToken" value={token} readOnly />
      </form>
      <Turnstile onToken={setToken} resetKey={state} />
      <Button type="submit" form={formId} disabled={pending || !token}>
        {t.updatePassword.submit}
      </Button>
    </div>
  );
}
