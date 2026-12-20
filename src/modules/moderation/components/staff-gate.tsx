import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getDictionary } from "@/lib/i18n";
import { requireUser } from "@/modules/identity/queries";
import { getStaffAccess } from "../queries";

const t = getDictionary().moderation;

/** Staff only ("not found" for everyone else); two-factor sessions only. */
export async function StaffGate({
  next,
  children,
}: {
  next: string;
  children: ReactNode;
}) {
  await requireUser(next);
  const { isStaff, aal2 } = await getStaffAccess();
  if (!isStaff) notFound();
  if (!aal2) {
    return (
      <p className="grid gap-2 text-sm">
        {t.needAal2}{" "}
        <Link
          href="/dashboard/security"
          className="underline underline-offset-4"
        >
          {t.verifyLink}
        </Link>
      </p>
    );
  }
  return <>{children}</>;
}
