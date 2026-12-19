"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { withdrawInvitation, type InvitationActionState } from "../actions";

const t = getDictionary().invitations;
const initial: InvitationActionState = { status: "idle" };

export function WithdrawButton({
  invitationId,
  gigId,
  workerName,
}: {
  invitationId: string;
  gigId: string;
  workerName: string;
}) {
  const [state, action, pending] = useActionState(withdrawInvitation, initial);
  return (
    <form
      action={action}
      className="grid gap-2"
      onSubmit={(e) => {
        if (
          !window.confirm(interpolate(t.withdrawConfirm, { name: workerName }))
        )
          e.preventDefault();
      }}
    >
      <FormMessage status={state.status} message={state.message} />
      <input type="hidden" name="invitationId" value={invitationId} />
      <input type="hidden" name="gigId" value={gigId} />
      <div>
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          {t.withdraw}
        </Button>
      </div>
    </form>
  );
}
