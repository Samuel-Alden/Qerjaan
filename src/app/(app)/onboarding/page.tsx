import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n";
import { requireUser } from "@/modules/identity/queries";
import { OnboardingForm } from "@/modules/profiles/components/onboarding-form";
import { getMyProfile } from "@/modules/profiles/queries";

const t = getDictionary().profiles.onboarding;

export const metadata: Metadata = { title: t.title };

export default function OnboardingPage() {
  return (
    <div className="mx-auto grid w-full max-w-lg gap-6 px-4 py-10 sm:px-6">
      <div className="grid gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
        <p className="text-muted-foreground">{t.intro}</p>
      </div>
      <Suspense
        fallback={
          <p className="text-muted-foreground">{getDictionary().nav.loading}</p>
        }
      >
        <OnboardingGate />
      </Suspense>
    </div>
  );
}

async function OnboardingGate() {
  await requireUser("/onboarding");
  if (await getMyProfile()) redirect("/dashboard");
  return <OnboardingForm />;
}
