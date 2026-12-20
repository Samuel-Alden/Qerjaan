import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import { formatMonthYear } from "@/lib/time";
import { ProfileAvatar } from "@/modules/profiles/components/profile-avatar";
import { ProfileBadges } from "@/modules/profiles/components/profile-badges";
import { getCurrentUser } from "@/modules/identity/queries";
import { getMyProfile, getPublicProfile } from "@/modules/profiles/queries";
import { BlockButton } from "@/modules/safety/components/block-button";
import { SkillList } from "@/modules/skills/components/skill-list";
import { getProfileSkills } from "@/modules/skills/queries";
import { ListingCard } from "@/modules/listings/components/listing-card";
import { getActiveListingsOf } from "@/modules/listings/queries";
import { ReportButton } from "@/modules/reports/components/report-button";
import { ProfileReviews } from "@/modules/reviews/components/profile-reviews";
import { WorkerStatus } from "@/modules/workers/components/worker-status";
import { getWorkerSettings } from "@/modules/workers/queries";

const dict = getDictionary();
const t = dict.profiles.public;

export const metadata: Metadata = { title: dict.app.name };

export default function PublicProfilePage({
  params,
}: PageProps<"/profiles/[id]">) {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <PublicProfile params={params} />
      </Suspense>
    </section>
  );
}

async function PublicProfile({
  params,
}: {
  params: PageProps<"/profiles/[id]">["params"];
}) {
  const { id } = await params;
  const profile = await getPublicProfile(id);
  if (
    !profile ||
    !profile.id ||
    !profile.account_type ||
    !profile.display_name
  ) {
    notFound();
  }
  // Signed-in viewers other than the owner can report reviews.
  const viewer = (await getCurrentUser()) ? await getMyProfile() : null;
  const canReport = viewer !== null && viewer.id !== profile.id;

  return (
    <article className="grid gap-4">
      <div className="flex items-center gap-4">
        <ProfileAvatar path={profile.avatar_path} name={profile.display_name} />
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {profile.display_name}
          </h1>
          {profile.area_label ? (
            <p className="text-sm text-muted-foreground">
              {profile.area_label}
            </p>
          ) : null}
        </div>
      </div>
      <ProfileBadges
        accountType={profile.account_type}
        isContactVerified={profile.is_contact_verified ?? false}
        businessVerificationState={profile.business_verification_state}
        isClientEnabled={profile.is_client_enabled ?? false}
        isWorkerEnabled={profile.is_worker_enabled ?? false}
      />
      <p className="whitespace-pre-line">{profile.bio ?? t.noBio}</p>
      <PublicWorkerStatus profileId={profile.id} />
      <SkillList skills={await getProfileSkills(profile.id)} />
      <PublicListings profileId={profile.id} />
      {profile.is_worker_enabled ? (
        <ProfileReviews
          profileId={profile.id}
          role="worker"
          canReport={canReport}
        />
      ) : null}
      {profile.is_client_enabled ? (
        <ProfileReviews
          profileId={profile.id}
          role="client"
          canReport={canReport}
        />
      ) : null}
      <BlockControl profileId={profile.id} name={profile.display_name} />
      {profile.member_since ? (
        <p className="text-sm text-muted-foreground">
          {interpolate(t.memberSince, {
            date: formatMonthYear(profile.member_since),
          })}
        </p>
      ) : null}
    </article>
  );
}

/** "Blokir" for signed-in users with a profile, on profiles other than their own. */
async function BlockControl({
  profileId,
  name,
}: {
  profileId: string;
  name: string;
}) {
  const user = await getCurrentUser();
  if (!user) return null;
  const me = await getMyProfile();
  if (!me || me.id === profileId) return null;
  return (
    <div className="flex flex-wrap items-start gap-4">
      <BlockButton profileId={profileId} name={name} />
      <ReportButton targetType="profile" targetId={profileId} />
    </div>
  );
}

async function PublicWorkerStatus({ profileId }: { profileId: string }) {
  const settings = await getWorkerSettings(profileId);
  return settings ? <WorkerStatus settings={settings} /> : null;
}

async function PublicListings({ profileId }: { profileId: string }) {
  const listings = await getActiveListingsOf(profileId);
  if (listings.length === 0) return null;
  return (
    <section className="grid gap-2" aria-labelledby="profile-listings">
      <h2 id="profile-listings" className="text-lg font-semibold">
        {dict.listings.public.otherListings}
      </h2>
      <ul className="grid gap-3">
        {listings.map((l) => (
          <ListingCard key={l.id} listing={l} />
        ))}
      </ul>
    </section>
  );
}
