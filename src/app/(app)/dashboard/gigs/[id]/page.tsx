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
import { GigActions } from "@/modules/gigs/components/gig-actions";
import { formatGigBudget, formatGigSchedule } from "@/modules/gigs/format";
import { gigDoneMessage } from "@/modules/gigs/messages";
import { ReleaseButton } from "@/modules/invitations/components/release-button";
import { WithdrawButton } from "@/modules/invitations/components/withdraw-button";
import {
  invitationErrorMessage,
  MAX_ACTIVE_INVITATIONS,
} from "@/modules/invitations/messages";
import { getGigInvitations } from "@/modules/invitations/queries";
import { getConversationIdsByInvitation } from "@/modules/messaging/queries";
import { AutoMatchPanel } from "@/modules/matching/components/auto-match-panel";
import { getMatchRun } from "@/modules/matching/queries";
import { formatIdr } from "@/lib/money";
import { ProfileAvatar } from "@/modules/profiles/components/profile-avatar";
import { getMyGig } from "@/modules/gigs/queries";
import { gigIdSchema } from "@/modules/gigs/schemas";
import { requireUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.gigs;

export const metadata: Metadata = { title: t.myTitle };

export default function GigPage({
  params,
  searchParams,
}: PageProps<"/dashboard/gigs/[id]">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Link
        href="/dashboard/gigs"
        className="text-sm underline underline-offset-4"
      >
        {t.actions.back}
      </Link>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <Gig params={params} searchParams={searchParams} />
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

async function Gig({
  params,
  searchParams,
}: {
  params: PageProps<"/dashboard/gigs/[id]">["params"];
  searchParams: PageProps<"/dashboard/gigs/[id]">["searchParams"];
}) {
  const { id } = await params;
  await requireUser(`/dashboard/gigs/${encodeURIComponent(id)}`);
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  const parsedId = gigIdSchema.safeParse(id);
  if (!parsedId.success) notFound();
  // Owner only in M9: anyone else gets "not found".
  const gig = await getMyGig(parsedId.data);
  if (!gig) notFound();

  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;
  const { done, invite, auto } = await searchParams;
  const run = gig.status === "draft" ? null : await getMatchRun(gig.id);
  const runActive =
    run !== null &&
    (run.status === "running" ||
      run.status === "awaiting_terms" ||
      run.status === "paused");
  const autoMessage =
    auto === "started"
      ? dict.autoMatch.started
      : auto === "stopped"
        ? dict.autoMatch.stopped
        : auto === "resumed"
          ? dict.autoMatch.resumed
          : undefined;
  const currentLine =
    runActive && run.currentWorkerName
      ? run.currentStatus === "pending" && run.currentExpiresAt
        ? interpolate(dict.autoMatch.current, {
            name: run.currentWorkerName,
            time: formatDateTime(run.currentExpiresAt, tz),
          })
        : run.currentStatus === "accepted"
          ? interpolate(dict.autoMatch.currentAccepted, {
              name: run.currentWorkerName,
            })
          : null
      : null;
  const invitations =
    gig.status === "draft" ? [] : await getGigInvitations(gig.id);
  const conversationIds = await getConversationIdsByInvitation(
    invitations.map((i) => i.id),
  );
  const inviteError =
    typeof invite === "string"
      ? interpolate(dict.invitations.errors.inviteAfterPublish, {
          reason: invitationErrorMessage(invite),
        })
      : null;

  return (
    <article className="grid gap-5">
      <FormMessage status="success" message={gigDoneMessage(done)} />
      <FormMessage status="success" message={autoMessage} />
      {inviteError ? (
        <FormMessage status="error" message={inviteError} />
      ) : null}
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{gig.title}</h1>
          <span className="rounded-full border px-2 py-0.5 text-xs">
            {t.status[gig.effectiveStatus]}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          {gig.categoryName} · {t.deliveryMode[gig.deliveryMode]}
        </p>
        {gig.status === "open" && gig.effectiveStatus === "expired" ? (
          <p className="text-sm">{t.detail.expiredNote}</p>
        ) : null}
        {gig.status === "cancelled" && gig.cancelReason ? (
          <p className="text-sm">
            {interpolate(t.detail.cancelledBecause, {
              reason: t.cancelReason[gig.cancelReason],
            })}
          </p>
        ) : null}
      </div>

      <p className="whitespace-pre-line">{gig.description}</p>

      <dl className="grid gap-3">
        {gig.deliverables ? (
          <Row label={t.detail.deliverables}>{gig.deliverables}</Row>
        ) : null}
        <Row label={t.detail.skills}>
          {gig.skills.map((s) => s.name).join(", ")}
        </Row>
        <Row label={t.detail.budget}>
          {formatGigBudget(gig)}
          {gig.budgetIsStrict ? ` (${t.detail.strict})` : ""}
        </Row>
        <Row label={t.detail.schedule}>{formatGigSchedule(gig, tz)}</Row>
        {gig.location ? (
          <>
            <Row label={t.detail.location}>
              {gig.location.areaName}, {gig.location.district} ·{" "}
              {interpolate(t.detail.radius, {
                km: gig.location.searchRadiusM / 1000,
              })}
            </Row>
            {gig.location.address ? (
              <Row label={t.detail.address}>{gig.location.address}</Row>
            ) : null}
          </>
        ) : null}
      </dl>

      {gig.effectiveStatus === "open" ? (
        <div>
          <Button asChild>
            <Link href={`/dashboard/gigs/${gig.id}/workers`}>
              {dict.matching.find}
            </Link>
          </Button>
        </div>
      ) : null}
      {gig.effectiveStatus === "open" || runActive ? (
        <AutoMatchPanel
          gigId={gig.id}
          run={
            run
              ? {
                  status: run.status,
                  attempts: run.attempts,
                  maxAttempts: run.maxAttempts,
                }
              : null
          }
          manualActive={
            !runActive &&
            invitations.some(
              (i) => i.status === "pending" || i.status === "accepted",
            )
          }
          currentLine={currentLine}
        />
      ) : null}

      {gig.status !== "draft" ? (
        <div className="grid gap-3">
          <h2 className="text-lg font-semibold">
            {dict.invitations.gigSectionTitle}
          </h2>
          {invitations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {interpolate(dict.invitations.gigSectionEmpty, {
                max: MAX_ACTIVE_INVITATIONS,
              })}
            </p>
          ) : (
            <ul
              className="grid gap-3"
              aria-label={dict.invitations.gigSectionTitle}
            >
              {invitations.map((i) => {
                const name = i.workerName ?? dict.invitations.unavailableName;
                return (
                  <li
                    key={i.id}
                    className="grid gap-2 rounded-lg border p-3"
                    data-testid="gig-invitation"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <ProfileAvatar
                        path={i.workerAvatarPath}
                        name={name}
                        size={32}
                      />
                      {i.workerName ? (
                        <Link
                          href={`/profiles/${i.workerProfileId}`}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {name}
                        </Link>
                      ) : (
                        <span className="font-medium">{name}</span>
                      )}
                      <span className="rounded-full border px-2 py-0.5 text-xs">
                        {dict.invitations.status[i.status]}
                      </span>
                    </div>
                    {i.status === "declined" && i.declineReason ? (
                      <p className="text-sm">
                        {interpolate(dict.invitations.declinedBecause, {
                          reason:
                            dict.invitations.declineReasons[i.declineReason],
                        })}
                      </p>
                    ) : null}
                    {i.status === "pending" ? (
                      <p className="text-sm text-muted-foreground">
                        {interpolate(dict.invitations.expiresAt, {
                          time: formatDateTime(i.expiresAt, tz),
                        })}
                      </p>
                    ) : null}
                    {i.proposedPriceIdr ? (
                      <p className="text-sm">
                        {interpolate(dict.invitations.proposedPrice, {
                          amount: formatIdr(i.proposedPriceIdr),
                        })}
                      </p>
                    ) : null}
                    {conversationIds.get(i.id) ? (
                      <Link
                        href={`/dashboard/conversations/${conversationIds.get(i.id)}`}
                        className="text-sm underline underline-offset-4"
                      >
                        {dict.messaging.open}
                      </Link>
                    ) : null}
                    {i.status === "accepted" || i.status === "converted" ? (
                      <Link
                        href={`/dashboard/agreements/${i.id}`}
                        className="text-sm font-medium underline underline-offset-4"
                      >
                        {i.status === "converted"
                          ? dict.engagements.view
                          : dict.agreements.open}
                      </Link>
                    ) : null}
                    {i.status === "accepted" ? (
                      <ReleaseButton
                        invitationId={i.id}
                        label={dict.invitations.releaseClient}
                      />
                    ) : null}
                    {i.status === "pending" ? (
                      <WithdrawButton
                        invitationId={i.id}
                        gigId={gig.id}
                        workerName={name}
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}

      <GigActions gigId={gig.id} effectiveStatus={gig.effectiveStatus} />
    </article>
  );
}
