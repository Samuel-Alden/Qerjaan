"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { releaseInvitation, type InvitationActionState } from "../actions";

const t = getDictionary().invitations;
const initial: InvitationActionState = { status: "idle" };

/** Releases an accepted invitation (either party) before terms exist. */
export function ReleaseButton({
  invitationId,
  label,
}: {
  invitationId: string;
  label: string;
}) {
  const [state, action, pending] = useActionState(releaseInvitation, initial);
  return (
    <form
      action={action}
      className="grid gap-2"
      onSubmit={(e) => {
        if (!window.confirm(t.releaseConfirm)) e.preventDefault();
      }}
    >
      <FormMessage status={state.status} message={state.message} />
      <input type="hidden" name="invitationId" value={invitationId} />
      <div>
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          {label}
        </Button>
      </div>
    </form>
  );
}
