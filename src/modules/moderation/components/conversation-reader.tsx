"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { type ConversationState, readReportedConversation } from "../actions";

const t = getDictionary().moderation;
const initial: ConversationState = { status: "idle" };

/** OQ-20: a deliberate, logged read (a POST, never on page load). */
export function ConversationReader({ reportId }: { reportId: string }) {
  const [state, action, pending] = useActionState(
    readReportedConversation,
    initial,
  );
  return (
    <div className="grid gap-3">
      <form action={action} className="grid gap-2 rounded-lg border p-3">
        <p className="text-sm text-muted-foreground">{t.actions.readHint}</p>
        <input type="hidden" name="reportId" value={reportId} />
        <label htmlFor="read-reason" className="text-sm font-medium">
          {t.actions.reason}
        </label>
        <textarea
          id="read-reason"
          name="reason"
          rows={2}
          maxLength={2000}
          required
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs"
        />
        <FormMessage
          status={state.status === "error" ? "error" : "idle"}
          message={state.message}
        />
        <div>
          <Button type="submit" variant="outline" disabled={pending}>
            {t.actions.read}
          </Button>
        </div>
      </form>
      {state.messages ? (
        <ol className="grid gap-2" aria-label={t.actions.readTitle}>
          {state.messages.map((m) => (
            <li key={m.id} className="rounded-md border p-2 text-sm">
              <span className="font-medium">{m.sender ?? "—"}</span>
              {m.isHidden ? (
                <span className="text-muted-foreground">
                  {" "}
                  {t.actions.hiddenMessage}
                </span>
              ) : null}
              {/* Plain text; React escapes it. */}
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
