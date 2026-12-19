import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormMessage } from "@/components/form-field";
import { getDictionary } from "@/lib/i18n";
import { requireUser } from "@/modules/identity/queries";
import { ProfileAvatar } from "@/modules/profiles/components/profile-avatar";
import { getMyProfile } from "@/modules/profiles/queries";
import { UnblockButton } from "@/modules/safety/components/unblock-button";
import { getMyBlocks } from "@/modules/safety/queries";

const dict = getDictionary();
const t = dict.safety;

export const metadata: Metadata = { title: t.blocks.title };

export default function BlocksPage({
  searchParams,
}: PageProps<"/dashboard/blocks">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t.blocks.title}
      </h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <Blocks searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Blocks({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard/blocks">["searchParams"];
}) {
  await requireUser("/dashboard/blocks");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");

  const { done } = await searchParams;
  const doneMessage =
    done === "blocked"
      ? t.messages.blocked
      : done === "unblocked"
        ? t.messages.unblocked
        : undefined;
  const blocks = await getMyBlocks();

  return (
    <div className="grid gap-4">
      <FormMessage status="success" message={doneMessage} />
      <p className="text-sm text-muted-foreground">{t.blocks.intro}</p>
      {blocks.length === 0 ? (
        <p>{t.blocks.empty}</p>
      ) : (
        <ul className="grid gap-3" aria-label={t.blocks.title}>
          {blocks.map((b) => {
            // Profiles that are no longer active come without name or avatar.
            const name = b.display_name ?? t.blocks.unavailable;
            return (
              <li
                key={b.profile_id}
                className="flex items-center justify-between gap-4 rounded-lg border p-3"
              >
                <div className="flex items-center gap-3">
                  <ProfileAvatar path={b.avatar_path} name={name} size={40} />
                  <span className="font-medium">{name}</span>
                </div>
                <UnblockButton profileId={b.profile_id} name={name} />
              </li>
            );
          })}
        </ul>
      )}
      <Link href="/dashboard" className="text-sm underline underline-offset-4">
        {dict.dashboard.title}
      </Link>
    </div>
  );
}
