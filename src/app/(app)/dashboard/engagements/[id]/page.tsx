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
import { ReportButton } from "@/modules/reports/components/report-button";
import {
  EngagementActions,
  ResolveGig,
} from "@/modules/engagements/components/engagement-actions";
import { formatAgreedPrice } from "@/modules/engagements/format";
import {
  getEngagement,
  getEngagementTimeline,
} from "@/modules/engagements/queries";
import { engagementIdSchema } from "@/modules/engagements/schemas";
import { requireUser } from "@/modules/identity/queries";
import { getConversationIdsByInvitation } from "@/modules/messaging/queries";
import { ReviewForm } from "@/modules/reviews/components/review-form";
import { getEngagementReviews } from "@/modules/reviews/queries";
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
  const [conversationIds, timeline, reviews] = await Promise.all([
    getConversationIdsByInvitation([e.invitationId]),
    getEngagementTimeline(e.id),
    e.status === "completed"
      ? getEngagementReviews(e.id)
      : Promise.resolve(null),
  ]);
  const conversationId = conversationIds.get(e.invitationId);
  const doneMessage =
    done === "created"
      ? t.created
      : done === "reviewed"
        ? dict.reviews.sent
        : typeof done === "string" && Object.hasOwn(t.done, done)
          ? t.done[done as keyof typeof t.done]
          : null;
  const reasonLabel = (r: string | null) =>
    r && Object.hasOwn(t.cancelReasons, r)
      ? t.cancelReasons[r as keyof typeof t.cancelReasons]
      : "";

  return (
    <article className="grid gap-5">
      {doneMessage ? (
        <FormMessage status="success" message={doneMessage} />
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
        {e.status === "cancelled" && e.cancelReason === "system" ? (
          <p className="text-sm">{t.cancelledSystem}</p>
        ) : e.status === "cancelled" ? (
          <p className="text-sm">
            {interpolate(t.cancelledBy, {
              who: e.cancelledByMe ? t.you : t.other,
              reason: reasonLabel(e.cancelReason),
            })}
            {e.cancelNote ? ` · ${e.cancelNote}` : ""}
          </p>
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
      <ReportButton targetType="engagement" targetId={e.id} />

      {e.status === "completion_submitted" && e.myRole === "worker" ? (
        <p className="text-sm text-muted-foreground">{t.waitingClient}</p>
      ) : null}
      <EngagementActions
        engagementId={e.id}
        status={e.status}
        role={e.myRole}
      />
      {e.status === "cancelled" &&
      e.myRole === "client" &&
      e.gigStatus === "filled" ? (
        <ResolveGig engagementId={e.id} gigId={e.gigId} />
      ) : null}
      {reviews ? (
        <section
          className="grid gap-3 rounded-lg border p-4"
          aria-labelledby="reviews"
        >
          <h2 id="reviews" className="text-lg font-semibold">
            {dict.reviews.title}
          </h2>
          {reviews.canReview ? (
            <>
              <p className="text-sm text-muted-foreground">
                {interpolate(dict.reviews.intro, {
                  time: formatDateTime(reviews.windowEndsAt, tz),
                })}
              </p>
              <ReviewForm engagementId={e.id} />
            </>
          ) : null}
          {reviews.myRating ? (
            <p className="text-sm" data-testid="my-review">
              {dict.reviews.yours}: {"★".repeat(reviews.myRating)}
              {reviews.myBody ? ` · ${reviews.myBody}` : ""}
            </p>
          ) : !reviews.canReview ? (
            <p className="text-sm">{dict.reviews.closed}</p>
          ) : null}
          {reviews.otherRating ? (
            <p className="text-sm" data-testid="other-review">
              {interpolate(dict.reviews.theirs, { name })}:{" "}
              {"★".repeat(reviews.otherRating)}
              {reviews.otherBody ? ` · ${reviews.otherBody}` : ""}
            </p>
          ) : reviews.myRating ? (
            <p className="text-sm text-muted-foreground">
              {dict.reviews.waiting}
            </p>
          ) : null}
        </section>
      ) : null}
      {timeline.length > 0 ? (
        <section className="grid gap-2" aria-labelledby="timeline">
          <h2 id="timeline" className="text-lg font-semibold">
            {t.timeline}
          </h2>
          <ol className="grid gap-1 text-sm">
            {timeline.map((ev, i) => (
              <li key={i}>
                {formatDateTime(ev.createdAt, tz)} · {t.status[ev.toStatus]} ·{" "}
                {t.roles[ev.actorRole]}
                {ev.reason === "changes_requested"
                  ? ` · ${t.changesRequested}`
                  : ev.reason
                    ? ` · ${reasonLabel(ev.reason)}`
                    : ""}
              </li>
            ))}
          </ol>
        </section>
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
