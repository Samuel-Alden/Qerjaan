import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import { isIndonesianTimezone, PILOT_TIMEZONE } from "@/lib/time";
import { requireUser } from "@/modules/identity/queries";
import { ChatPanel } from "@/modules/messaging/components/chat-panel";
import { getConversation, getMessages } from "@/modules/messaging/queries";
import { conversationIdSchema } from "@/modules/messaging/schemas";
import { ProfileAvatar } from "@/modules/profiles/components/profile-avatar";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.messaging;

export const metadata: Metadata = { title: t.title };

export default function ConversationPage({
  params,
}: PageProps<"/dashboard/conversations/[id]">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-5 px-4 py-10 sm:px-6">
      <Link
        href="/dashboard/conversations"
        className="text-sm underline underline-offset-4"
      >
        {t.listTitle}
      </Link>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <Conversation params={params} />
      </Suspense>
    </section>
  );
}

async function Conversation({
  params,
}: {
  params: PageProps<"/dashboard/conversations/[id]">["params"];
}) {
  const { id } = await params;
  await requireUser(`/dashboard/conversations/${encodeURIComponent(id)}`);
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  const parsed = conversationIdSchema.safeParse(id);
  if (!parsed.success) notFound();
  // Participants only, and not when blocked: anyone else gets "not found".
  const conv = await getConversation(parsed.data);
  if (!conv) notFound();
  const messages = await getMessages(conv.id);
  const name = conv.otherName ?? t.unavailableName;
  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;
  const contextHref =
    conv.myRole === "client"
      ? `/dashboard/gigs/${conv.gigId}`
      : `/dashboard/invitations/${conv.invitationId}`;

  return (
    <>
      <div className="flex items-center gap-3">
        <ProfileAvatar path={conv.otherAvatarPath} name={name} size={40} />
        <div className="grid">
          <h1 className="text-xl font-semibold tracking-tight">
            {interpolate(t.chatWith, { name })}
          </h1>
          <Link
            href={contextHref}
            className="text-sm text-muted-foreground underline underline-offset-4"
          >
            {interpolate(t.about, { title: conv.gigTitle })} ·{" "}
            {dict.invitations.status[conv.invitationStatus]}
          </Link>
        </div>
      </div>
      <p className="rounded-md border bg-muted px-3 py-2 text-sm" role="note">
        {t.safety}
      </p>
      <ChatPanel
        conversationId={conv.id}
        myProfileId={profile.id}
        otherName={name}
        initialMessages={messages}
        isOpen={conv.isOpen}
        timezone={tz}
      />
    </>
  );
}
