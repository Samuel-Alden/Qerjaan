import type { ReactNode } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import { LEGAL_DATE, LEGAL_VERSION, type LegalDocument } from "../content";

const t = getDictionary().legal;

/** A policy page: draft banner, version, sections. Static (no request data). */
export function LegalPage({
  doc,
  versioned = false,
  children,
}: {
  doc: LegalDocument;
  /** Terms and Privacy carry the accepted version. */
  versioned?: boolean;
  children?: ReactNode;
}) {
  return (
    <article className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <p
        role="note"
        className="rounded-md border border-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-50"
      >
        {t.draftBanner}
      </p>
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{doc.title}</h1>
        {versioned ? (
          <p className="text-sm text-muted-foreground">
            {interpolate(t.version, {
              version: LEGAL_VERSION,
              date: LEGAL_DATE,
            })}
          </p>
        ) : null}
      </header>
      <p>{doc.intro}</p>
      {doc.sections.map((s) => (
        <section key={s.heading} className="grid gap-2">
          <h2 className="text-lg font-semibold">{s.heading}</h2>
          {s.paragraphs.map((para) => (
            <p key={para}>{para}</p>
          ))}
        </section>
      ))}
      {children}
    </article>
  );
}
