import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormMessage } from "@/components/form-field";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/modules/identity/queries";
import { TotpSetup } from "@/modules/staff/components/totp-setup";

const dict = getDictionary();
const t = dict.staff;

export const metadata: Metadata = { title: t.securityTitle };

export default function SecurityPage({
  searchParams,
}: PageProps<"/dashboard/security">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link href="/dashboard" className="text-sm underline underline-offset-4">
        {dict.dashboard.title}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">
        {t.securityTitle}
      </h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <Security searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Security({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard/security">["searchParams"];
}) {
  await requireUser("/dashboard/security");
  const supabase = await createClient();
  // Staff only (OQ-22); everyone else gets "not found".
  const { data: isStaff } = await supabase.rpc("am_i_staff");
  if (isStaff !== true) notFound();
  const [{ data: factors }, { data: aal }] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  const verified = factors?.totp?.[0] ?? null;
  const { done } = await searchParams;

  return (
    <div className="grid gap-4">
      {done === "verified" ? (
        <FormMessage status="success" message={t.success} />
      ) : null}
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {verified ? <p className="text-sm">{t.enrolled}</p> : null}
      {aal?.currentLevel === "aal2" ? (
        <p className="text-sm font-medium" data-testid="aal2">
          {t.verified}
        </p>
      ) : (
        <>
          {verified ? <p className="text-sm">{t.notVerified}</p> : null}
          <TotpSetup factorId={verified?.id ?? null} />
        </>
      )}
    </div>
  );
}
