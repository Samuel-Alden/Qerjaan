"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { acceptLegalTerms, type AcceptState } from "../actions";

const t = getDictionary().legal;
const initial: AcceptState = { status: "idle" };

/** "Accept the updated terms" before the dashboard (approved 2026-12-20). */
export function AcceptForm({ version }: { version: string }) {
  const [state, action, pending] = useActionState(acceptLegalTerms, initial);
  return (
    <section className="mx-auto grid w-full max-w-xl gap-4 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t.gate.title}</h1>
      <p>{t.gate.intro}</p>
      <p className="flex flex-wrap gap-4 text-sm">
        <Link
          href="/terms"
          className="underline underline-offset-4"
          target="_blank"
        >
          {t.links.terms}
        </Link>
        <Link
          href="/privacy"
          className="underline underline-offset-4"
          target="_blank"
        >
          {t.links.privacy}
        </Link>
      </p>
      <form action={action} className="grid gap-3">
        <input type="hidden" name="version" value={version} />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="agree" required className="mt-1" />
          <span>{t.acceptCheckbox}</span>
        </label>
        <FormMessage status={state.status} message={state.message} />
        <div>
          <Button type="submit" disabled={pending}>
            {t.gate.accept}
          </Button>
        </div>
      </form>
    </section>
  );
}
