"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { confirmEmailLink, type FormState } from "../actions";

const initial: FormState = { status: "idle" };

/** One explicit click completes the email link (POST, origin-checked). */
export function ConfirmLinkForm({
  tokenHash,
  type,
  next,
}: {
  tokenHash: string;
  type: string;
  next?: string;
}) {
  const [state, action, pending] = useActionState(confirmEmailLink, initial);
  return (
    <form action={action} className="grid gap-4">
      <FormMessage status={state.status} message={state.message} />
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Button type="submit" disabled={pending}>
        {getDictionary().auth.confirmLink.continue}
      </Button>
    </form>
  );
}
