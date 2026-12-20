"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { type ReviewState, submitReview } from "../actions";

const t = getDictionary().reviews;
const initial: ReviewState = { status: "idle" };

export function ReviewForm({ engagementId }: { engagementId: string }) {
  const [state, action, pending] = useActionState(submitReview, initial);
  return (
    <form action={action} className="grid gap-3">
      <FormMessage status={state.status} message={state.message} />
      <input type="hidden" name="engagementId" value={engagementId} />
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">{t.rating}</legend>
        <div className="flex flex-wrap gap-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="flex items-center gap-1 text-sm">
              <input type="radio" name="rating" value={n} required />
              {interpolate(t.stars, { n })}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="review-body" className="text-sm font-medium">
        {t.body}
      </label>
      <textarea
        id="review-body"
        name="body"
        rows={3}
        maxLength={1000}
        aria-describedby="review-body-hint"
        className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs"
      />
      <p id="review-body-hint" className="text-sm text-muted-foreground">
        {t.bodyHint}
      </p>
      <div>
        <Button type="submit" disabled={pending}>
          {t.send}
        </Button>
      </div>
    </form>
  );
}
