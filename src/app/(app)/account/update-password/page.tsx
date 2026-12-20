import type { Metadata } from "next";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n";
import { UpdatePasswordForm } from "@/modules/identity/components/auth-forms";
import { isRecoverySession, requireUser } from "@/modules/identity/queries";

const t = getDictionary().auth.updatePassword;

export const metadata: Metadata = { title: t.title };

export default function UpdatePasswordPage() {
  return (
    <div className="mx-auto grid w-full max-w-md gap-6 px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      <Suspense
        fallback={
          <p className="text-muted-foreground">{getDictionary().nav.loading}</p>
        }
      >
        <SignedInOnly />
      </Suspense>
    </div>
  );
}

async function SignedInOnly() {
  await requireUser("/account/update-password");
  return <UpdatePasswordForm needsCurrent={!(await isRecoverySession())} />;
}
