import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import { requireUser } from "@/modules/identity/queries";
import { getMyConversations } from "@/modules/messaging/queries";
import { ProfileAvatar } from "@/modules/profiles/components/profile-avatar";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.messaging;

export const metadata: Metadata = { title: t.listTitle };

export default function ConversationsPage() {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link href="/dashboard" className="text-sm underline underline-offset-4">
        {dict.dashboard.title}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t.listTitle}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <List />
      </Suspense>
    </section>
  );
}

async function List() {
  await requireUser("/dashboard/conversations");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  const items = await getMyConversations();
  if (items.length === 0) return <p>{t.empty}</p>;
  return (
    <ul className="grid gap-3" aria-label={t.listTitle}>
      {items.map((c) => {
        const name = c.otherName ?? t.unavailableName;
        return (
          <li key={c.id}>
            <Link
              href={`/dashboard/conversations/${c.id}`}
              className="flex items-start gap-3 rounded-lg border p-3 hover:bg-muted"
            >
              <ProfileAvatar path={c.otherAvatarPath} name={name} size={40} />
              <span className="grid min-w-0 gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{name}</span>
                  {c.isUnread ? (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                      {t.unread}
                    </span>
                  ) : null}
                </span>
                <span className="text-sm text-muted-foreground">
                  {interpolate(t.about, { title: c.gigTitle })} ·{" "}
                  {dict.invitations.status[c.invitationStatus]}
                </span>
                {c.lastMessagePreview ? (
                  <span className="truncate text-sm">
                    {c.lastMessagePreview}
                  </span>
                ) : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
