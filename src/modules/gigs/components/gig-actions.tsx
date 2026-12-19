"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import {
  changeGigStatus,
  deleteGigDraft,
  type GigActionState,
} from "../actions";
import { CANCEL_REASONS, type GigStatus } from "../schemas";

const t = getDictionary().gigs;
const initial: GigActionState = { status: "idle" };

/** Actions for one of the client's gigs, by its effective status. */
export function GigActions({
  gigId,
  effectiveStatus,
}: {
  gigId: string;
  effectiveStatus: GigStatus;
}) {
  const [state, change, changing] = useActionState(changeGigStatus, initial);
  const [delState, remove, removing] = useActionState(deleteGigDraft, initial);
  const pending = changing || removing;
  const isDraft = effectiveStatus === "draft";
  // An open gig past its date (lazy expiry) can still be cancelled.
  const canCancel = effectiveStatus === "open" || effectiveStatus === "expired";
  const message = state.message ?? delState.message;
  const status = delState.status === "error" ? "error" : state.status;

  return (
    <div className="grid gap-3">
      <FormMessage status={status} message={message} />
      <div className="flex flex-wrap items-end gap-3">
        {isDraft || effectiveStatus === "open" ? (
          <Button asChild variant="outline" size="sm">
            <Link href={`/dashboard/gigs/${gigId}/edit`}>{t.actions.edit}</Link>
          </Button>
        ) : null}
        {isDraft ? (
          <form action={change}>
            <input type="hidden" name="gigId" value={gigId} />
            <input type="hidden" name="status" value="open" />
            <Button type="submit" size="sm" disabled={pending}>
              {t.actions.publish}
            </Button>
          </form>
        ) : null}
        {isDraft ? (
          <form
            action={remove}
            onSubmit={(e) => {
              if (!window.confirm(t.actions.deleteConfirm)) e.preventDefault();
            }}
          >
            <input type="hidden" name="gigId" value={gigId} />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={pending}
            >
              {t.actions.deleteDraft}
            </Button>
          </form>
        ) : null}
      </div>
      {canCancel ? (
        <form
          action={change}
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            if (!window.confirm(t.actions.cancelConfirm)) e.preventDefault();
          }}
        >
          <input type="hidden" name="gigId" value={gigId} />
          <input type="hidden" name="status" value="cancelled" />
          <div className="grid gap-1.5">
            <label htmlFor="cancelReason" className="text-sm font-medium">
              {t.actions.cancelReason}
            </label>
            <select
              id="cancelReason"
              name="cancelReason"
              defaultValue=""
              className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
            >
              <option value="">–</option>
              {CANCEL_REASONS.map((r) => (
                <option key={r} value={r}>
                  {t.cancelReason[r]}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" size="sm" variant="outline" disabled={pending}>
            {t.actions.cancel}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
