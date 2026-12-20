"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { PILOT_TIMEZONE } from "@/lib/time";
import { completeOnboarding, type ProfileFormState } from "../actions";
import { Checkbox, FieldError, TimezoneSelect } from "./form-controls";

const t = getDictionary().profiles;
const legal = getDictionary().legal;
const initial: ProfileFormState = { status: "idle" };

export function OnboardingForm() {
  const [state, action, pending] = useActionState(completeOnboarding, initial);
  const [accountType, setAccountType] = useState<string>(
    state.values?.accountType ?? "individual",
  );
  const v = state.values;
  const errors = state.fieldErrors ?? {};

  return (
    <form action={action} className="grid gap-6" noValidate>
      <FormMessage status={state.status} message={state.message} />

      <fieldset
        className="grid gap-2"
        aria-describedby={`accountType-hint${errors.accountType ? " accountType-error" : ""}`}
      >
        <legend className="text-sm font-medium">{t.fields.accountType}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(["individual", "business"] as const).map((type) => (
            <label
              key={type}
              className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm has-[:checked]:border-primary"
            >
              <input
                type="radio"
                name="accountType"
                value={type}
                checked={accountType === type}
                onChange={() => setAccountType(type)}
                className="size-4 accent-primary"
              />
              {t.accountType[type]}
            </label>
          ))}
        </div>
        <p id="accountType-hint" className="text-sm text-muted-foreground">
          {t.onboarding.accountTypeHint}
        </p>
        <FieldError id="accountType-error" error={errors.accountType} />
      </fieldset>

      <FormField
        id="displayName"
        label={
          accountType === "business"
            ? t.fields.displayNameBusiness
            : t.fields.displayNameIndividual
        }
        autoComplete={accountType === "business" ? "organization" : "nickname"}
        required
        maxLength={80}
        defaultValue={v?.displayName}
        error={errors.displayName}
      />

      <TimezoneSelect
        defaultValue={v?.timezone ?? PILOT_TIMEZONE}
        error={errors.timezone}
      />

      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium">{t.fields.capabilities}</legend>
        <p className="text-sm text-muted-foreground">
          {t.fields.capabilitiesHint}
        </p>
        <Checkbox
          name="isClientEnabled"
          label={t.capabilities.client}
          hint={t.capabilities.clientHint}
          defaultChecked={v ? v.isClientEnabled === "on" : true}
        />
        <Checkbox
          name="isWorkerEnabled"
          label={t.capabilities.worker}
          hint={t.capabilities.workerHint}
          defaultChecked={v?.isWorkerEnabled === "on"}
        />
      </fieldset>

      <Checkbox
        name="ageAttested"
        label={t.fields.ageAttestation}
        required
        error={errors.ageAttested}
      />

      <div className="grid gap-1">
        <Checkbox
          name="termsAccepted"
          label={legal.acceptCheckbox}
          required
          error={errors.termsAccepted}
        />
        <p className="text-sm text-muted-foreground">
          <Link
            href="/terms"
            className="underline underline-offset-4"
            target="_blank"
          >
            {legal.links.terms}
          </Link>
          {" · "}
          <Link
            href="/privacy"
            className="underline underline-offset-4"
            target="_blank"
          >
            {legal.links.privacy}
          </Link>
        </p>
      </div>

      <Button type="submit" disabled={pending}>
        {t.onboarding.submit}
      </Button>
    </form>
  );
}
