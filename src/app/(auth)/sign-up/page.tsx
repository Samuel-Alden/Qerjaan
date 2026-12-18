import type { Metadata } from "next";
import Link from "next/link";
import { getDictionary } from "@/lib/i18n";
import { SignUpForm } from "@/modules/identity/components/auth-forms";

const t = getDictionary().auth.signUp;

export const metadata: Metadata = { title: t.title };

export default function SignUpPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
        <p className="text-muted-foreground">{t.intro}</p>
      </div>
      <SignUpForm />
      <p className="text-sm text-muted-foreground">
        {t.haveAccount}{" "}
        <Link
          href="/sign-in"
          className="font-medium text-foreground underline underline-offset-4"
        >
          {getDictionary().nav.signIn}
        </Link>
      </p>
    </div>
  );
}
