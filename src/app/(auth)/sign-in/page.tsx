import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n";
import { safeNextPath } from "@/lib/safe-redirect";
import { SignInForm } from "@/modules/identity/components/auth-forms";

const t = getDictionary().auth.signIn;

export const metadata: Metadata = { title: t.title };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      {/* The fallback must not be a working form: submitting it would drop ?next=. */}
      <Suspense
        fallback={
          <p className="text-muted-foreground">{getDictionary().nav.loading}</p>
        }
      >
        <SignInWithNext searchParams={searchParams} />
      </Suspense>
      <p className="text-sm text-muted-foreground">
        {t.noAccount}{" "}
        <Link
          href="/sign-up"
          className="font-medium text-foreground underline underline-offset-4"
        >
          {getDictionary().nav.signUp}
        </Link>
      </p>
    </div>
  );
}

// searchParams is request data, so it is read behind the Suspense boundary.
async function SignInWithNext({
  searchParams,
}: {
  searchParams: PageProps<"/sign-in">["searchParams"];
}) {
  const { next } = await searchParams;
  const raw = typeof next === "string" ? next : undefined;
  return <SignInForm next={raw ? safeNextPath(raw) : undefined} />;
}
