import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import {
  formatDateTime,
  isIndonesianTimezone,
  PILOT_TIMEZONE,
} from "@/lib/time";
import { Disclaimers } from "@/modules/engagements/components/disclaimers";
import { formatAgreedPrice } from "@/modules/engagements/format";
import { getEngagement } from "@/modules/engagements/queries";
import { engagementIdSchema } from "@/modules/engagements/schemas";
import { requireUser } from "@/modules/identity/queries";
import { getConversationIdsByInvitation } from "@/modules/messaging/queries";
import { ProfileAvatar } from "@/modules/profiles/components/profile-avatar";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.engagements;

export const metadata: Metadata = { title: t.title };

export default function EngagementPage({
  params,
  searchParams,
}: PageProps<"/dashboard/engagements/[id]">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-5 px-4 py-10 sm:px-6">
      <Link
        href="/dashboard/engagements"
        className="text-sm underline underline-offset-4"
      >
        {t.listTitle}
      </Link>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <EngagementView params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-line">{children}</dd>
    </div>
  );
}

async function EngagementView({
  params,
  searchParams,
}: {
  params: PageProps<"/dashboard/engagements/[id]">["params"];
  searchParams: PageProps<"/dashboard/engagements/[id]">["searchParams"];
}) {
  const { id } = await params;
  await requireUser(`/dashboard/engagements/${encodeURIComponent(id)}`);
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  const parsed = engagementIdSchema.safeParse(id);
  if (!parsed.success) notFound();
  // The two parties only: anyone else gets "not found".
  const e = await getEngagement(parsed.data);
  if (!e) notFound();
  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;
  const name = e.otherName ?? dict.invitations.unavailableName;
  const { done } = await searchParams;
  const conversationId = (
    await getConversationIdsByInvitation([e.invitationId])
  ).get(e.invitationId);

  return (
    <article className="grid gap-5">
      {done === "created" ? (
        <FormMessage status="success" message={t.created} />
      ) : null}
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            {e.gigTitle}
          </h1>
          <span className="rounded-full border px-2 py-0.5 text-xs">
            {t.status[e.status]}
          </span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <ProfileAvatar path={e.otherAvatarPath} name={name} size={28} />
          <span>
            {e.myRole === "client" ? t.asClient : t.asWorker} ·{" "}
            {interpolate(t.with, { name })}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          {interpolate(t.confirmedAt, {
            time: formatDateTime(e.confirmedAt, tz),
          })}
        </p>
        {e.status === "cancelled" && e.cancelReason === "blocked" ? (
          <p className="text-sm">{t.cancelledBlocked}</p>
        ) : null}
      </div>

      <dl className="grid gap-3">
        <Row label={t.fields.scope}>{e.scope}</Row>
        {e.deliverables ? (
          <Row label={t.fields.deliverables}>{e.deliverables}</Row>
        ) : null}
        <Row label={t.fields.price}>
          {formatAgreedPrice(e.priceType, e.priceIdr, e.estimatedHours)}
        </Row>
        <Row label={t.fields.dueAt}>{formatDateTime(e.dueAt, tz)}</Row>
        <Row label={t.fields.mode}>
          {dict.gigs.deliveryMode[e.deliveryMode]}
        </Row>
        {e.paymentArrangement ? (
          <Row label={t.fields.payment}>{e.paymentArrangement}</Row>
        ) : null}
        {e.deliveryMode === "physical" && e.areaLabel ? (
          <Row label={t.fields.area}>{e.areaLabel}</Row>
        ) : null}
        {e.deliveryMode === "physical" && (e.address || e.areaName) ? (
          <Row label={t.fields.address}>
            {[e.address, e.areaName].filter(Boolean).join(", ")}
          </Row>
        ) : null}
      </dl>

      <Disclaimers inPerson={e.deliveryMode === "physical"} />

      {e.status === "confirmed" ? (
        <p className="text-sm text-muted-foreground">{t.nextSteps}</p>
      ) : null}
      {conversationId ? (
        <div>
          <Button asChild variant="outline">
            <Link href={`/dashboard/conversations/${conversationId}`}>
              {dict.messaging.open}
            </Link>
          </Button>
        </div>
      ) : null}
    </article>
  );
}
