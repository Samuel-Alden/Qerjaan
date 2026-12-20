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
  timezoneAbbreviation,
  utcToLocalInput,
} from "@/lib/time";
import { ConfirmTermsButton } from "@/modules/engagements/components/confirm-terms-button";
import { Disclaimers } from "@/modules/engagements/components/disclaimers";
import {
  TermsForm,
  type TermsDefaults,
} from "@/modules/engagements/components/terms-form";
import { formatAgreedPrice } from "@/modules/engagements/format";
import { getAgreement, type Agreement } from "@/modules/engagements/queries";
import { requireUser } from "@/modules/identity/queries";
import { invitationIdSchema } from "@/modules/invitations/schemas";
import { getConversationIdsByInvitation } from "@/modules/messaging/queries";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.agreements;

export const metadata: Metadata = { title: t.title };

export default function AgreementPage({
  params,
  searchParams,
}: PageProps<"/dashboard/agreements/[invitationId]">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-5 px-4 py-10 sm:px-6">
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <AgreementView params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

/** Defaults for a new proposal: the latest version, else the gig and invitation. */
function defaultsFor(
  a: Agreement,
  tz: Parameters<typeof utcToLocalInput>[1],
): TermsDefaults {
  const latest = a.terms[0];
  if (latest) {
    return {
      scope: latest.scope,
      deliverables: latest.deliverables ?? "",
      priceType: latest.priceType,
      price: String(latest.priceIdr),
      hours: latest.estimatedHours ? String(latest.estimatedHours) : "",
      dueAt: utcToLocalInput(latest.dueAt, tz),
      payment: latest.paymentArrangement ?? "",
    };
  }
  const due =
    a.gigScheduleType === "window"
      ? a.gigEndsAt
      : a.gigScheduleType === "deadline"
        ? a.gigDeadlineAt
        : a.gigStartsAt;
  const price = a.proposedPriceIdr ?? a.gigBudgetMaxIdr ?? a.gigBudgetMinIdr;
  return {
    scope: a.gigDescription,
    deliverables: a.gigDeliverables ?? "",
    priceType: "fixed",
    price: price ? String(price) : "",
    hours: "",
    dueAt: due ? utcToLocalInput(due, tz) : "",
    payment: "",
  };
}

async function AgreementView({
  params,
  searchParams,
}: {
  params: PageProps<"/dashboard/agreements/[invitationId]">["params"];
  searchParams: PageProps<"/dashboard/agreements/[invitationId]">["searchParams"];
}) {
  const { invitationId } = await params;
  await requireUser(
    `/dashboard/agreements/${encodeURIComponent(invitationId)}`,
  );
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  const parsed = invitationIdSchema.safeParse(invitationId);
  if (!parsed.success) notFound();
  // The two parties only (not when blocked): anyone else gets "not found".
  const a = await getAgreement(parsed.data);
  if (!a) notFound();
  if (a.engagementId) redirect(`/dashboard/engagements/${a.engagementId}`);

  const tz = isIndonesianTimezone(profile.timezone)
    ? profile.timezone
    : PILOT_TIMEZONE;
  const other = a.otherName ?? dict.invitations.unavailableName;
  const { done } = await searchParams;
  const doneMessage =
    done === "proposed"
      ? t.messages.proposed
      : done === "confirmed"
        ? t.messages.confirmed
        : null;
  const latest = a.terms[0];
  const live = a.invitationStatus === "accepted";
  const iConfirmed = latest
    ? a.myRole === "client"
      ? latest.clientConfirmed
      : latest.workerConfirmed
    : false;
  const conversationId = (
    await getConversationIdsByInvitation([a.invitationId])
  ).get(a.invitationId);
  const backHref =
    a.myRole === "client"
      ? `/dashboard/gigs/${a.gigId}`
      : `/dashboard/invitations/${a.invitationId}`;

  return (
    <>
      <Link href={backHref} className="text-sm underline underline-offset-4">
        {a.gigTitle}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      {doneMessage ? (
        <FormMessage status="success" message={doneMessage} />
      ) : null}
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      {a.invitationStatus === "abandoned" ? (
        <p className="text-sm">{t.expired}</p>
      ) : !live ? (
        <p className="text-sm">{t.notAccepted}</p>
      ) : a.termsDeadline ? (
        <p className="text-sm">
          {interpolate(t.deadline, {
            time: formatDateTime(a.termsDeadline, tz),
          })}
        </p>
      ) : null}

      <Disclaimers inPerson={a.gigDeliveryMode === "physical"} />

      {latest ? (
        <article
          className="grid gap-3 rounded-lg border p-4"
          data-testid="latest-terms"
        >
          <h2 className="font-semibold">
            {interpolate(t.latest, { version: latest.version })}
          </h2>
          <p className="text-sm text-muted-foreground">
            {latest.proposedByMe
              ? t.proposedByMe
              : interpolate(t.proposedByOther, { name: other })}
          </p>
          <dl className="grid gap-2 text-sm">
            <div>
              <dt className="text-muted-foreground">
                {dict.engagements.fields.scope}
              </dt>
              <dd className="whitespace-pre-line">{latest.scope}</dd>
            </div>
            {latest.deliverables ? (
              <div>
                <dt className="text-muted-foreground">
                  {dict.engagements.fields.deliverables}
                </dt>
                <dd className="whitespace-pre-line">{latest.deliverables}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-muted-foreground">
                {dict.engagements.fields.price}
              </dt>
              <dd>
                {formatAgreedPrice(
                  latest.priceType,
                  latest.priceIdr,
                  latest.estimatedHours,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                {dict.engagements.fields.dueAt}
              </dt>
              <dd>{formatDateTime(latest.dueAt, tz)}</dd>
            </div>
            {latest.paymentArrangement ? (
              <div>
                <dt className="text-muted-foreground">
                  {dict.engagements.fields.payment}
                </dt>
                <dd>{latest.paymentArrangement}</dd>
              </div>
            ) : null}
          </dl>
          <p className="text-sm font-medium">
            {latest.clientConfirmed && latest.workerConfirmed
              ? t.confirmedBoth
              : iConfirmed
                ? interpolate(t.waitingOther, { name: other })
                : t.waitingMe}
          </p>
          {live && !iConfirmed ? (
            <ConfirmTermsButton
              invitationId={a.invitationId}
              version={latest.version}
            />
          ) : null}
        </article>
      ) : live ? (
        <p className="text-sm">{t.noTerms}</p>
      ) : null}

      {live ? (
        <div className="grid gap-3">
          <h2 className="text-lg font-semibold">
            {latest ? t.proposeNew : t.proposeTitle}
          </h2>
          <TermsForm
            invitationId={a.invitationId}
            defaults={defaultsFor(a, tz)}
            tzLabel={timezoneAbbreviation(tz)}
            submitLabel={t.propose}
          />
        </div>
      ) : null}

      {a.terms.length > 1 ? (
        <details className="grid gap-2">
          <summary className="cursor-pointer text-sm font-medium">
            {t.history}
          </summary>
          <ul className="mt-2 grid gap-2 text-sm">
            {a.terms.slice(1).map((v) => (
              <li key={v.version} className="rounded-md border p-2">
                {interpolate(t.version, { version: v.version })} ·{" "}
                {formatAgreedPrice(v.priceType, v.priceIdr, v.estimatedHours)} ·{" "}
                {formatDateTime(v.dueAt, tz)}
              </li>
            ))}
          </ul>
        </details>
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
    </>
  );
}
