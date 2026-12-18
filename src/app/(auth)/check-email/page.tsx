import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { ResendConfirmationForm } from "@/modules/identity/components/auth-forms";

const t = getDictionary().auth.checkEmail;

export const metadata: Metadata = { title: t.title };

export default function CheckEmailPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
        <p>{t.body}</p>
      </div>
      <p className="text-sm text-muted-foreground">{t.notReceived}</p>
      <ResendConfirmationForm />
    </div>
  );
}
