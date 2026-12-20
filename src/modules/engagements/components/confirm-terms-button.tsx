"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { confirmTerms, type TermsFormState } from "../actions";

const t = getDictionary().agreements;
const initial: TermsFormState = { status: "idle" };

/** Confirms one named version: if the terms changed since, it fails (TERMS_OUTDATED). */
export function ConfirmTermsButton({
  invitationId,
  version,
}: {
  invitationId: string;
  version: number;
}) {
  const [state, action, pending] = useActionState(confirmTerms, initial);
  return (
    <form action={action} className="grid gap-2">
      <FormMessage status={state.status} message={state.message} />
      <input type="hidden" name="invitationId" value={invitationId} />
      <input type="hidden" name="version" value={version} />
      <p className="text-sm text-muted-foreground">{t.confirmHint}</p>
      <div>
        <Button type="submit" disabled={pending}>
          {interpolate(t.confirm, { version })}
        </Button>
      </div>
    </form>
  );
}
