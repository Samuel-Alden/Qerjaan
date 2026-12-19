"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { inviteWorker, type InvitationActionState } from "../actions";
import { NOTE_MAX } from "../schemas";

const t = getDictionary().invitations;
const initial: InvitationActionState = { status: "idle" };
const controlClass =
  "w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** "Undang" on a candidate: an optional note and proposed price. */
export function InviteForm({
  gigId,
  workerProfileId,
  workerName,
  listingId,
}: {
  gigId: string;
  workerProfileId: string;
  workerName: string;
  listingId: string | null;
}) {
  const [state, action, pending] = useActionState(inviteWorker, initial);
  if (state.status === "success") {
    return <FormMessage status="success" message={state.message} />;
  }
  const noteId = `note-${workerProfileId}`;
  const priceId = `price-${workerProfileId}`;
  return (
    <details className="grid gap-3">
      <summary className="inline-flex h-8 w-fit cursor-pointer items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground">
        {t.invite}
      </summary>
      <form
        action={action}
        className="mt-3 grid gap-3"
        aria-label={interpolate(t.inviteTitle, { name: workerName })}
      >
        <FormMessage status={state.status} message={state.message} />
        <input type="hidden" name="gigId" value={gigId} />
        <input type="hidden" name="workerProfileId" value={workerProfileId} />
        {listingId ? (
          <input type="hidden" name="listingId" value={listingId} />
        ) : null}
        <div className="grid gap-2">
          <label htmlFor={noteId} className="text-sm font-medium">
            {t.note}
          </label>
          <textarea
            id={noteId}
            name="note"
            rows={3}
            maxLength={NOTE_MAX}
            aria-describedby={`${noteId}-hint`}
            className={`${controlClass} py-2`}
          />
          <p id={`${noteId}-hint`} className="text-sm text-muted-foreground">
            {t.noteHint}
          </p>
        </div>
        <FormField
          id={priceId}
          name="price"
          label={t.price}
          hint={t.priceHint}
          inputMode="numeric"
          autoComplete="off"
        />
        <div>
          <Button type="submit" size="sm" disabled={pending}>
            {t.send}
          </Button>
        </div>
      </form>
    </details>
  );
}
