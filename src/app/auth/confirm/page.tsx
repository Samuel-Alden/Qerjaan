import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import { ConfirmLinkForm } from "@/modules/identity/components/confirm-link-form";
import { getCurrentUser } from "@/modules/identity/queries";
import { emailLinkSchema } from "@/modules/identity/schemas";

const t = getDictionary().auth.confirmLink;

export const metadata: Metadata = {
  title: t.title,
  // Token links must never be indexed or leak through referrers.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ConfirmLinkPage({
  searchParams,
}: PageProps<"/auth/confirm">) {
  return (
    <div className="mx-auto grid w-full max-w-md gap-6 px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      <Suspense
        fallback={
          <p className="text-muted-foreground">{getDictionary().nav.loading}</p>
        }
      >
        <ConfirmLinkContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/**
 * Shows the link's purpose and a Continue button. Nothing is verified on GET:
 * the token is only used when the user submits the form.
 */
async function ConfirmLinkContent({
  searchParams,
}: {
  searchParams: PageProps<"/auth/confirm">["searchParams"];
}) {
  const params = await searchParams;
  const parsed = emailLinkSchema.safeParse({
    tokenHash: params.token_hash,
    type: params.type,
    next: typeof params.next === "string" ? params.next : undefined,
  });
  if (!parsed.success) {
    redirect("/auth/error");
  }

  const current = await getCurrentUser();
  const purpose =
    parsed.data.type === "recovery"
      ? t.recovery
      : parsed.data.type === "email_change"
        ? t.emailChange
        : t.email;

  return (
    <div className="grid gap-4">
      <p>{purpose}</p>
      {current && parsed.data.type !== "email_change" ? (
        <p
          role="note"
          className="rounded-md border border-amber-500/50 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
        >
          {interpolate(t.switchAccountWarning, { email: current.email ?? "" })}
        </p>
      ) : null}
      <ConfirmLinkForm
        tokenHash={parsed.data.tokenHash}
        type={parsed.data.type}
        next={parsed.data.next}
      />
    </div>
  );
}
