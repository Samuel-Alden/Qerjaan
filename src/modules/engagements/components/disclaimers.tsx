import { getDictionary } from "@/lib/i18n";

const t = getDictionary().disclaimers;

/** Payment disclaimer (ENG-05) and, for in-person work, the safety reminder. Wording approved for the pilot (OQ-21). */
export function Disclaimers({ inPerson }: { inPerson: boolean }) {
  return (
    <div className="grid gap-2" data-testid="disclaimers">
      <p className="rounded-md border bg-muted px-3 py-2 text-sm" role="note">
        {t.payment}
      </p>
      {inPerson ? (
        <p className="rounded-md border bg-muted px-3 py-2 text-sm" role="note">
          {t.inPerson}
        </p>
      ) : null}
    </div>
  );
}
