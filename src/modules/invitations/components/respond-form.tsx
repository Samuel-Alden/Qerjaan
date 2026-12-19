"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { respondToInvitation, type InvitationActionState } from "../actions";
import { DECLINE_REASONS } from "../schemas";

const t = getDictionary().invitations;
const initial: InvitationActionState = { status: "idle" };
const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Accept or decline (with an optional reason) a pending invitation. */
export function RespondForm({ invitationId }: { invitationId: string }) {
  const [state, action, pending] = useActionState(respondToInvitation, initial);
  return (
    <div className="grid gap-3">
      <FormMessage status={state.status} message={state.message} />
      {state.status === "success" ? null : (
        <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
          <form action={action}>
            <input type="hidden" name="invitationId" value={invitationId} />
            <input type="hidden" name="accept" value="yes" />
            <Button type="submit" disabled={pending} className="w-full">
              {t.accept}
            </Button>
          </form>
          <form action={action} className="grid gap-2">
            <input type="hidden" name="invitationId" value={invitationId} />
            <input type="hidden" name="accept" value="no" />
            <label htmlFor="reason" className="text-sm font-medium">
              {t.declineReason}
            </label>
            <select
              id="reason"
              name="reason"
              className={selectClass}
              defaultValue=""
            >
              <option value="">{t.noReason}</option>
              {DECLINE_REASONS.map((r) => (
                <option key={r} value={r}>
                  {t.declineReasons[r]}
                </option>
              ))}
            </select>
            <Button type="submit" variant="outline" disabled={pending}>
              {t.decline}
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
