"use client";

import { useActionState, useState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { proposeTerms, type TermsFormState } from "../actions";
import type { AgreementPriceType } from "../schemas";

const t = getDictionary().agreements;
const initial: TermsFormState = { status: "idle" };
const controlClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

export type TermsDefaults = {
  scope: string;
  deliverables: string;
  priceType: AgreementPriceType;
  price: string;
  hours: string;
  /** datetime-local value in the viewer's timezone. */
  dueAt: string;
  payment: string;
};

export function TermsForm({
  invitationId,
  defaults,
  tzLabel,
  submitLabel,
}: {
  invitationId: string;
  defaults: TermsDefaults;
  tzLabel: string;
  submitLabel: string;
}) {
  const [state, action, pending] = useActionState(proposeTerms, initial);
  const [priceType, setPriceType] = useState<AgreementPriceType>(
    defaults.priceType,
  );
  const e = state.fieldErrors ?? {};

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <input type="hidden" name="invitationId" value={invitationId} />
      <div className="grid gap-2">
        <label htmlFor="scope" className="text-sm font-medium">
          {t.fields.scope}
        </label>
        <textarea
          id="scope"
          name="scope"
          rows={4}
          maxLength={4000}
          defaultValue={defaults.scope}
          aria-describedby="scope-hint"
          aria-invalid={e.scope ? true : undefined}
          className={controlClass}
        />
        <p id="scope-hint" className="text-sm text-muted-foreground">
          {t.fields.scopeHint}
        </p>
        {e.scope ? <p className="text-sm text-destructive">{e.scope}</p> : null}
      </div>
      <div className="grid gap-2">
        <label htmlFor="deliverables" className="text-sm font-medium">
          {t.fields.deliverables}
        </label>
        <textarea
          id="deliverables"
          name="deliverables"
          rows={2}
          maxLength={2000}
          defaultValue={defaults.deliverables}
          className={controlClass}
        />
        {e.deliverables ? (
          <p className="text-sm text-destructive">{e.deliverables}</p>
        ) : null}
      </div>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">{t.fields.priceType}</legend>
        <div className="flex flex-wrap gap-4">
          {(["fixed", "hourly"] as const).map((pt) => (
            <label key={pt} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="priceType"
                value={pt}
                checked={priceType === pt}
                onChange={() => setPriceType(pt)}
              />
              {t.fields[pt]}
            </label>
          ))}
        </div>
      </fieldset>
      <FormField
        id="price"
        label={priceType === "hourly" ? t.fields.rate : t.fields.price}
        inputMode="numeric"
        autoComplete="off"
        defaultValue={defaults.price}
        error={e.price}
      />
      {priceType === "hourly" ? (
        <FormField
          id="hours"
          label={t.fields.hours}
          inputMode="numeric"
          autoComplete="off"
          defaultValue={defaults.hours}
          error={e.hours}
        />
      ) : null}
      <FormField
        id="dueAt"
        label={interpolate(t.fields.dueAt, { tz: tzLabel })}
        type="datetime-local"
        defaultValue={defaults.dueAt}
        error={e.dueAt}
      />
      <FormField
        id="payment"
        label={t.fields.payment}
        hint={t.fields.paymentHint}
        maxLength={500}
        defaultValue={defaults.payment}
        error={e.payment}
      />
      <div>
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
