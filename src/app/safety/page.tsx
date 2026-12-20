import type { Metadata } from "next";
import { LegalPage } from "@/modules/legal/components/legal-page";
import { safety } from "@/modules/legal/content";

export const metadata: Metadata = { title: safety.title };

export default function Page() {
  return <LegalPage doc={safety} />;
}
