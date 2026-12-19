"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import {
  type LifecycleState,
  resolveCancelledGig,
  transitionEngagement,
} from "../actions";
import {
  allowedActions,
  CANCEL_REASONS,
  type EngagementStatus,
} from "../domain/transitions";

const t = getDictionary().engagements;
const initial: LifecycleState = { status: "idle" };
const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** The buttons this role may use now (the database re-checks every one). */
export function EngagementActions({
  engagementId,
  status,
  role,
}: {
  engagementId: string;
  status: EngagementStatus;
  role: "client" | "worker";
}) {
  const [state, action, pending] = useActionState(
    transitionEngagement,
    initial,
  );
  const actions = allowedActions(status, role);
  if (actions.length === 0) return null;
  const confirm =
    (a: keyof typeof t.confirmPrompts) => (e: React.FormEvent) => {
      if (!window.confirm(t.confirmPrompts[a])) e.preventDefault();
    };

  return (
    <div className="grid gap-3">
      <FormMessage status={state.status} message={state.message} />
      <div className="flex flex-wrap gap-3">
        {actions
          .filter((a) => a !== "cancel")
          .map((a) => (
            <form key={a} action={action} onSubmit={confirm(a)}>
              <input type="hidden" name="engagementId" value={engagementId} />
              <input type="hidden" name="action" value={a} />
              <Button
                type="submit"
                disabled={pending}
                variant={a === "request_changes" ? "outline" : "default"}
              >
                {t.actions[a]}
              </Button>
            </form>
          ))}
      </div>
      {actions.includes("cancel") ? (
        <details className="grid gap-2">
          <summary className="cursor-pointer text-sm font-medium">
            {t.actions.cancel}
          </summary>
          <form
            action={action}
            onSubmit={confirm("cancel")}
            className="mt-2 grid gap-3"
          >
            <input type="hidden" name="engagementId" value={engagementId} />
            <input type="hidden" name="action" value="cancel" />
            <label htmlFor="reason" className="text-sm font-medium">
              {t.cancelReason}
            </label>
            <select
              id="reason"
              name="reason"
              required
              defaultValue=""
              className={selectClass}
            >
              <option value="" disabled>
                —
              </option>
              {CANCEL_REASONS.map((r) => (
                <option key={r} value={r}>
                  {t.cancelReasons[r]}
                </option>
              ))}
            </select>
            <label htmlFor="note" className="text-sm font-medium">
              {t.cancelNote}
            </label>
            <textarea
              id="note"
              name="note"
              rows={2}
              maxLength={500}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs"
            />
            <div>
              <Button type="submit" variant="outline" disabled={pending}>
                {t.actions.cancel}
              </Button>
            </div>
          </form>
        </details>
      ) : null}
    </div>
  );
}

/** PRD-8: after a cancellation the client reopens or closes the gig. */
export function ResolveGig({
  engagementId,
  gigId,
}: {
  engagementId: string;
  gigId: string;
}) {
  const [state, action, pending] = useActionState(resolveCancelledGig, initial);
  return (
    <div className="grid gap-3 rounded-lg border p-4">
      <h2 className="font-semibold">{t.resolveTitle}</h2>
      <p className="text-sm text-muted-foreground">{t.resolveHint}</p>
      <FormMessage status={state.status} message={state.message} />
      <div className="flex flex-wrap gap-3">
        {(["yes", "no"] as const).map((r) => (
          <form key={r} action={action}>
            <input type="hidden" name="engagementId" value={engagementId} />
            <input type="hidden" name="gigId" value={gigId} />
            <input type="hidden" name="reopen" value={r} />
            <Button
              type="submit"
              variant={r === "yes" ? "default" : "outline"}
              disabled={pending}
            >
              {r === "yes" ? t.reopen : t.close}
            </Button>
          </form>
        ))}
      </div>
    </div>
  );
}
