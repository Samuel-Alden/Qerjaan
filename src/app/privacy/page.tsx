import type { Metadata } from "next";
import { LegalPage } from "@/modules/legal/components/legal-page";
import { privacy } from "@/modules/legal/content";

export const metadata: Metadata = { title: privacy.title };

export default function Page() {
  return <LegalPage doc={privacy} versioned />;
}
