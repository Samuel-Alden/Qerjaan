import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import { requireUser } from "@/modules/identity/queries";

const t = getDictionary().dashboard;

export const metadata: Metadata = { title: t.title };

export default function DashboardPage() {
  return (
    <section className="mx-auto grid w-full max-w-5xl gap-4 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      <Suspense
        fallback={
          <p className="text-muted-foreground">{getDictionary().nav.loading}</p>
        }
      >
        <DashboardContent />
      </Suspense>
    </section>
  );
}

async function DashboardContent() {
  const user = await requireUser("/dashboard");
  return (
    <div className="grid gap-3">
      <p>{interpolate(t.signedInAs, { email: user.email ?? "" })}</p>
      <p className="text-muted-foreground">{t.placeholder}</p>
      <Link
        href="/account/update-password"
        className="text-sm underline underline-offset-4"
      >
        {t.changePassword}
      </Link>
    </div>
  );
}
