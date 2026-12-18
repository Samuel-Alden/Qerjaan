import type { Metadata } from "next";
import Link from "next/link";
import { getDictionary } from "@/lib/i18n";
import { ForgotPasswordForm } from "@/modules/identity/components/auth-forms";

const t = getDictionary().auth.forgotPassword;

export const metadata: Metadata = { title: t.title };

export default function ForgotPasswordPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
        <p className="text-muted-foreground">{t.intro}</p>
      </div>
      <ForgotPasswordForm />
      <Link href="/sign-in" className="text-sm underline underline-offset-4">
        {t.backToSignIn}
      </Link>
    </div>
  );
}
