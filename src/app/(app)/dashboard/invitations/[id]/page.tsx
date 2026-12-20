import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { formatIdr } from "@/lib/money";
import {
  formatDateTime,
  isIndonesianTimezone,
  PILOT_TIMEZONE,
} from "@/lib/time";
import { formatGigBudget, formatGigSchedule } from "@/modules/gigs/format";
import { requireUser } from "@/modules/identity/queries";
import { ReleaseButton } from "@/modules/invitations/components/release-button";
import { RespondForm } from "@/modules/invitations/components/respond-form";
import { ReportButton } from "@/modules/reports/components/report-button";
import { getInvitation } from "@/modules/invitations/queries";
import { getConversationIdsByInvitation } from "@/modules/messaging/queries";
import { invitationIdSchema } from "@/modules/invitations/schemas";
import { ProfileAvatar } from "@/modules/profiles/components/profile-avatar";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.invitations;
const BANDS = new Set(["lte5", "5_10", "10_25", "25_50"]);

export const metadata: Metadata = { title: t.title };

export default function InvitationPage({
  params,
  searchParams,
}: PageProps<"/dashboard/invitations/[id]">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link
        href="/dashboard/invitations"
        className="text-sm underline underline-offset-4"
      >
        {t.inboxTitle}
      </Link>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <Invitation params={params} searchParams={searchParams} />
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

async function Invitation({
  params,
  searchParams,
}: {
  params: PageProps<"/dashboard/invitations/[id]">["params"];
  searchParams: PageProps<"/dashboard/invitations/[id]">["searchParams"];
}) {
  const { id } = await params;
  await requireUser(`/dashboard/invitations/${encodeURIComponent(id)}`);
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  const parsed = invitationIdSchema.safeParse(id);
  if (!parsed.success) notFound();
  // Only the invited worker: anyone else gets "not found".
  const inv = await getInvitation(parsed.data);
  if (!inv) notFound();

  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;
  const band =
    inv.distanceBand && BANDS.has(inv.distanceBand)
      ? dict.browse.band[inv.distanceBand as keyof typeof dict.browse.band]
      : null;
  const released = inv.status === "accepted" || inv.status === "converted";
  const conversationId = (await getConversationIdsByInvitation([inv.id])).get(
    inv.id,
  );
  const { done } = await searchParams;
  const doneMessage =
    done === "accepted" ? t.accepted : done === "declined" ? t.declined : null;

  return (
    <article className="grid gap-5">
      {doneMessage ? (
        <FormMessage status="success" message={doneMessage} />
      ) : null}
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            {inv.gigTitle}
          </h1>
          <span className="rounded-full border px-2 py-0.5 text-xs">
            {t.status[inv.status]}
          </span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <ProfileAvatar
            path={inv.clientAvatarPath}
            name={inv.clientName}
            size={28}
          />
          <Link
            href={`/profiles/${inv.clientProfileId}`}
            className="underline-offset-4 hover:underline"
          >
            {interpolate(t.from, { name: inv.clientName })}
          </Link>
        </div>
        <p className="text-sm text-muted-foreground">
          {inv.categoryName} · {dict.gigs.deliveryMode[inv.deliveryMode]}
        </p>
        {inv.status === "pending" ? (
          <p className="text-sm">
            {interpolate(t.expiresAt, {
              time: formatDateTime(inv.expiresAt, tz),
            })}
          </p>
        ) : null}
      </div>

      {inv.note ? (
        <div className="grid gap-1 rounded-md border bg-muted px-3 py-2">
          <p className="text-sm font-medium">{t.noteLabel}</p>
          <p className="whitespace-pre-line text-sm">{inv.note}</p>
        </div>
      ) : null}

      <p className="whitespace-pre-line">{inv.gigDescription}</p>

      <dl className="grid gap-3">
        {inv.gigDeliverables ? (
          <Row label={dict.gigs.detail.deliverables}>{inv.gigDeliverables}</Row>
        ) : null}
        <Row label={dict.gigs.detail.skills}>{inv.skillNames.join(", ")}</Row>
        <Row label={t.budget}>
          {formatGigBudget(inv)}
          {inv.proposedPriceIdr
            ? ` · ${interpolate(t.proposedPrice, {
                amount: formatIdr(inv.proposedPriceIdr),
              })}`
            : null}
        </Row>
        <Row label={t.schedule}>{formatGigSchedule(inv, tz)}</Row>
        {inv.deliveryMode === "physical" ? (
          <Row label={t.location}>
            {[inv.areaLabel, band].filter(Boolean).join(" · ")}
          </Row>
        ) : null}
        {inv.deliveryMode === "physical" && released ? (
          <Row label={t.address}>
            {[inv.address, inv.areaName].filter(Boolean).join(", ")}
          </Row>
        ) : null}
      </dl>

      {inv.deliveryMode === "physical" && !released ? (
        <p className="text-sm text-muted-foreground">{t.addressAfterAccept}</p>
      ) : null}
      {inv.status === "declined" && inv.declineReason ? (
        <p className="text-sm">
          {interpolate(t.declinedBecause, {
            reason: t.declineReasons[inv.declineReason],
          })}
        </p>
      ) : null}

      {inv.status === "pending" ? <RespondForm invitationId={inv.id} /> : null}
      {inv.status === "accepted" ? (
        <>
          <div>
            <Button asChild>
              <Link href={`/dashboard/agreements/${inv.id}`}>
                {dict.agreements.open}
              </Link>
            </Button>
          </div>
          <ReleaseButton invitationId={inv.id} label={t.release} />
        </>
      ) : null}
      {inv.status === "converted" ? (
        <div>
          <Button asChild>
            <Link href={`/dashboard/agreements/${inv.id}`}>
              {dict.engagements.view}
            </Link>
          </Button>
        </div>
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
      <ReportButton targetType="gig" targetId={inv.gigId} />
      <p className="text-sm">
        {/* Blocking happens on the profile page (with its confirmation). */}
        <Link
          href={`/profiles/${inv.clientProfileId}`}
          className="underline underline-offset-4"
        >
          {t.blockClient}
        </Link>
      </p>
    </article>
  );
}
