import type { Metadata } from "next";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n";
import { LegalPage } from "@/modules/legal/components/legal-page";
import { prohibited } from "@/modules/legal/content";
import { getPolicyCategories } from "@/modules/legal/queries";

const dict = getDictionary();
const t = dict.legal;

export const metadata: Metadata = { title: prohibited.title };

export default function Page() {
  return (
    <LegalPage doc={prohibited}>
      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">{t.policyCategories}</h2>
        <Suspense
          fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
        >
          <Categories />
        </Suspense>
      </section>
    </LegalPage>
  );
}

/** Generated from the database, so it always matches what the app enforces. */
async function Categories() {
  const items = await getPolicyCategories();
  if (items.length === 0) return <p>{t.noPolicyCategories}</p>;
  return (
    <ul className="grid gap-1">
      {items.map((c) => (
        <li key={c.name}>
          {c.name}: {t.policyStatus[c.status]}
        </li>
      ))}
    </ul>
  );
}
