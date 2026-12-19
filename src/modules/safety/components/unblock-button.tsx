"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { unblockProfile, type SafetyActionState } from "../actions";

const t = getDictionary().safety.blocks;
const initial: SafetyActionState = { status: "idle" };

export function UnblockButton({
  profileId,
  name,
}: {
  profileId: string;
  name: string;
}) {
  const [state, unblock, pending] = useActionState(unblockProfile, initial);
  return (
    <form
      action={unblock}
      onSubmit={(e) => {
        if (!window.confirm(interpolate(t.unblockConfirm, { name })))
          e.preventDefault();
      }}
      className="grid justify-items-end gap-2"
    >
      <input type="hidden" name="profileId" value={profileId} />
      <Button
        type="submit"
        size="sm"
        variant="outline"
        disabled={pending}
        aria-label={`${t.unblock}: ${name}`}
      >
        {t.unblock}
      </Button>
      <FormMessage status={state.status} message={state.message} />
    </form>
  );
}
