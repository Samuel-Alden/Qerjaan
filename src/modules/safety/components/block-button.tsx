"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { blockProfile, type SafetyActionState } from "../actions";

const t = getDictionary().safety.block;
const initial: SafetyActionState = { status: "idle" };

/** "Blokir" on someone else's public profile, with a confirmation step. */
export function BlockButton({
  profileId,
  name,
}: {
  profileId: string;
  name: string;
}) {
  const [state, block, pending] = useActionState(blockProfile, initial);
  return (
    <form
      action={block}
      onSubmit={(e) => {
        if (!window.confirm(interpolate(t.confirm, { name })))
          e.preventDefault();
      }}
      className="grid justify-items-start gap-2"
    >
      <input type="hidden" name="profileId" value={profileId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {t.button}
      </Button>
      <FormMessage status={state.status} message={state.message} />
    </form>
  );
}
