import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import { getMyGig } from "@/modules/gigs/queries";
import { gigIdSchema } from "@/modules/gigs/schemas";
import { requireUser } from "@/modules/identity/queries";
import { formatListingPrice } from "@/modules/listings/format";
import { PAGE_SIZE, type Reason } from "@/modules/matching/domain/score";
import { PagedList } from "@/modules/matching/components/paged-list";
import { getEligibleWorkers, getMatchRun } from "@/modules/matching/queries";
import { InviteForm } from "@/modules/invitations/components/invite-form";
import { getGigInvitations } from "@/modules/invitations/queries";
import { ProfileAvatar } from "@/modules/profiles/components/profile-avatar";
import { getMyProfile } from "@/modules/profiles/queries";

const dict = getDictionary();
const t = dict.matching;

export const metadata: Metadata = { title: t.title };

export default function GigWorkersPage({
  params,
}: PageProps<"/dashboard/gigs/[id]/workers">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <Workers params={params} />
      </Suspense>
    </section>
  );
}

function reasonText(r: Reason): string {
  switch (r.code) {
    case "SKILLS_MATCH":
      return interpolate(t.reasons.skills, {
        matched: r.matched,
        required: r.required,
      });
    case "WITHIN_RADIUS":
      return interpolate(t.reasons.radius, { km: r.km });
    case "AVAILABLE":
      return t.reasons.available;
    case "PRICE_IN_BUDGET":
      return t.reasons.price;
  }
}

async function Workers({
  params,
}: {
  params: PageProps<"/dashboard/gigs/[id]/workers">["params"];
}) {
  const { id } = await params;
  await requireUser(`/dashboard/gigs/${encodeURIComponent(id)}/workers`);
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  const parsedId = gigIdSchema.safeParse(id);
  if (!parsedId.success) notFound();
  // Owner only: anyone else gets "not found".
  const gig = await getMyGig(parsedId.data);
  if (!gig) notFound();

  const back = (
    <Link
      href={`/dashboard/gigs/${gig.id}`}
      className="text-sm underline underline-offset-4"
    >
      {t.back}
    </Link>
  );
  const heading = (
    <div className="grid gap-1">
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      <p className="text-sm text-muted-foreground">{gig.title}</p>
    </div>
  );

  if (gig.effectiveStatus !== "open") {
    return (
      <>
        {back}
        {heading}
        <p>{t.notOpen}</p>
      </>
    );
  }

  const [result, invitations, run] = await Promise.all([
    getEligibleWorkers(gig),
    getGigInvitations(gig.id),
    getMatchRun(gig.id),
  ]);
  // OQ-4: no manual invitations while an automatic run is active.
  const autoActive =
    run !== null &&
    (run.status === "running" ||
      run.status === "awaiting_terms" ||
      run.status === "paused");
  // Statuses already have lazy expiry applied by the database.
  const activeInvites = new Set(
    invitations
      .filter((i) => i.status === "pending" || i.status === "accepted")
      .map((i) => i.workerProfileId),
  );
  if (!result.ok) {
    if (result.code === "GIG_NOT_FOUND") notFound();
    return (
      <>
        {back}
        {heading}
        <p role="alert">
          {result.code === "RATE_LIMITED" ? t.errors.rateLimited : t.notOpen}
        </p>
      </>
    );
  }

  const { candidates } = result;

  return (
    <>
      {back}
      {heading}
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {autoActive ? (
        <p className="rounded-md border bg-muted px-3 py-2 text-sm">
          {dict.autoMatch.autoActive}
        </p>
      ) : null}
      {candidates.length === 0 ? (
        <p>{t.none}</p>
      ) : (
        <PagedList
          label={t.title}
          pageSize={PAGE_SIZE}
          items={candidates.map((c) => (
            <li
              key={c.workerProfileId}
              className="grid gap-3 rounded-lg border p-4"
              data-testid="candidate"
            >
              <div className="flex items-center gap-3">
                <ProfileAvatar
                  path={c.avatarPath}
                  name={c.displayName}
                  size={40}
                />
                <div className="grid gap-0.5">
                  <Link
                    href={`/profiles/${c.workerProfileId}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {c.displayName}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {[
                      c.areaLabel,
                      c.distanceBand ? dict.browse.band[c.distanceBand] : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </div>
              <ul className="grid gap-1 text-sm">
                {c.reasons.map((r) => (
                  <li key={r.code}>✓ {reasonText(r)}</li>
                ))}
              </ul>
              {c.listingId && c.listingTitle ? (
                <p className="text-sm">
                  <Link
                    href={`/listings/${c.listingId}`}
                    className="underline underline-offset-4"
                  >
                    {interpolate(t.viewListing, { title: c.listingTitle })}
                  </Link>
                  {c.priceType
                    ? ` · ${formatListingPrice(c.priceType, c.priceIdr)}`
                    : null}
                </p>
              ) : null}
              {autoActive ? null : activeInvites.has(c.workerProfileId) ? (
                <p className="text-sm font-medium">
                  {dict.invitations.invited}
                </p>
              ) : (
                <InviteForm
                  gigId={gig.id}
                  workerProfileId={c.workerProfileId}
                  workerName={c.displayName}
                  listingId={c.listingId}
                />
              )}
            </li>
          ))}
        />
      )}
    </>
  );
}
