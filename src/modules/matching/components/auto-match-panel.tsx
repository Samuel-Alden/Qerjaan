"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import {
  type AutoMatchState,
  resumeAutoMatch,
  startAutoMatch,
  stopAutoMatch,
} from "../actions";

const t = getDictionary().autoMatch;
const initial: AutoMatchState = { status: "idle" };

/** "Cari otomatis" on an open gig (OQ-4: one mode at a time). */
export function AutoMatchPanel({
  gigId,
  run,
  manualActive,
  currentLine,
}: {
  gigId: string;
  run: {
    status: keyof typeof t.status;
    attempts: number;
    maxAttempts: number;
  } | null;
  manualActive: boolean;
  /** Pre-formatted on the server (timezone). */
  currentLine: string | null;
}) {
  const [startState, start, starting] = useActionState(startAutoMatch, initial);
  const [stopState, stop, stopping] = useActionState(stopAutoMatch, initial);
  const [resumeState, resume, resuming] = useActionState(
    resumeAutoMatch,
    initial,
  );
  const message =
    startState.message ?? stopState.message ?? resumeState.message;
  const active =
    run !== null &&
    ["running", "awaiting_terms", "paused"].includes(run.status);

  return (
    <section
      className="grid gap-3 rounded-lg border p-4"
      aria-labelledby="auto-match"
    >
      <h2 id="auto-match" className="font-semibold">
        {t.title}
      </h2>
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <FormMessage status={message ? "error" : "idle"} message={message} />
      {run ? (
        <div className="grid gap-1 text-sm" data-testid="auto-match-status">
          <p className="font-medium">{t.status[run.status]}</p>
          <p>
            {interpolate(t.attempts, {
              attempts: run.attempts,
              max: run.maxAttempts,
            })}
          </p>
          {currentLine ? <p>{currentLine}</p> : null}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-3">
        {!active ? (
          manualActive ? (
            <p className="text-sm">{t.manualActive}</p>
          ) : (
            <form action={start}>
              <input type="hidden" name="gigId" value={gigId} />
              <Button type="submit" disabled={starting}>
                {t.start}
              </Button>
            </form>
          )
        ) : null}
        {run?.status === "paused" ? (
          <form action={resume}>
            <input type="hidden" name="gigId" value={gigId} />
            <Button type="submit" disabled={resuming}>
              {t.resume}
            </Button>
          </form>
        ) : null}
        {active ? (
          <form
            action={stop}
            onSubmit={(e) => {
              if (!window.confirm(t.stopConfirm)) e.preventDefault();
            }}
          >
            <input type="hidden" name="gigId" value={gigId} />
            <Button type="submit" variant="outline" disabled={stopping}>
              {t.stop}
            </Button>
          </form>
        ) : null}
      </div>
    </section>
  );
}
