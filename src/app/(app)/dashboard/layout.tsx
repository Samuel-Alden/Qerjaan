import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n";
import { AcceptForm } from "@/modules/legal/components/accept-form";
import { getMyLegalStatus } from "@/modules/legal/queries";

const dict = getDictionary();

/**
 * Everyone who hasn't accepted the current Terms and Privacy Notice is asked
 * to before the dashboard (M19). This records consent; it is not access
 * control (pages, actions and RPCs keep their own checks). Pages still check
 * the session themselves.
 */
export default function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  return (
    <Suspense
      fallback={
        <p className="px-4 py-10 text-muted-foreground">{dict.nav.loading}</p>
      }
    >
      <LegalGate>{children}</LegalGate>
    </Suspense>
  );
}

async function LegalGate({ children }: { children: React.ReactNode }) {
  const status = await getMyLegalStatus();
  if (status?.needsAcceptance) {
    return <AcceptForm version={status.currentVersion} />;
  }
  return <>{children}</>;
}
