"use client";

import Link from "next/link";
import { useActionState } from "react";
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

const t = getDictionary().auth;
const initial: FormState = { status: "idle" };

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, initial);
  return (
    <form action={action} className="grid gap-4" noValidate>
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
      <Button type="submit" disabled={pending}>
        {t.signUp.submit}
      </Button>
    </form>
  );
}

export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, initial);
  return (
    <form action={action} className="grid gap-4" noValidate>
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
        <Link href="/forgot-password" className="underline underline-offset-4">
          {t.signIn.forgotPassword}
        </Link>
      </div>
      <Button type="submit" disabled={pending}>
        {t.signIn.submit}
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(
    requestPasswordReset,
    initial,
  );
  return (
    <form action={action} className="grid gap-4" noValidate>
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
      <Button type="submit" disabled={pending}>
        {t.forgotPassword.submit}
      </Button>
    </form>
  );
}

export function ResendConfirmationForm() {
  const [state, action, pending] = useActionState(resendConfirmation, initial);
  return (
    <form action={action} className="grid gap-4" noValidate>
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
      <Button type="submit" variant="outline" disabled={pending}>
        {t.checkEmail.resend}
      </Button>
    </form>
  );
}

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, initial);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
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
      <Button type="submit" disabled={pending}>
        {t.updatePassword.submit}
      </Button>
    </form>
  );
}
