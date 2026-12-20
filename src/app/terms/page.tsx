import type { Metadata } from "next";
import { LegalPage } from "@/modules/legal/components/legal-page";
import { terms } from "@/modules/legal/content";

export const metadata: Metadata = { title: terms.title };

export default function Page() {
  return <LegalPage doc={terms} versioned />;
}
