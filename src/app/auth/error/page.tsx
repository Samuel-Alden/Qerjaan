import type { Metadata } from "next";
import Link from "next/link";
import { getDictionary } from "@/lib/i18n";

const t = getDictionary().auth.linkError;

export const metadata: Metadata = { title: t.title };

export default function AuthLinkErrorPage() {
  return (
    <div className="mx-auto grid w-full max-w-md gap-4 px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      <p>{t.body}</p>
      <ul className="grid gap-2 text-sm">
        <li>
          <Link
            href="/forgot-password"
            className="underline underline-offset-4"
          >
            {t.requestNewReset}
          </Link>
        </li>
        <li>
          <Link href="/check-email" className="underline underline-offset-4">
            {t.resendConfirmation}
          </Link>
        </li>
      </ul>
    </div>
  );
}
