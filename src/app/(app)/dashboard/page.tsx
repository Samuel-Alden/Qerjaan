import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ModerationNotices } from "@/modules/moderation/components/moderation-notices";
import { getStaffAccess } from "@/modules/moderation/queries";
import { getDictionary, interpolate } from "@/lib/i18n";
import { requireUser } from "@/modules/identity/queries";
import { AvatarForm } from "@/modules/profiles/components/avatar-form";
import { ProfileAvatar } from "@/modules/profiles/components/profile-avatar";
import { ProfileBadges } from "@/modules/profiles/components/profile-badges";
import { ProfileEditForm } from "@/modules/profiles/components/profile-edit-form";
import { getMyProfile } from "@/modules/profiles/queries";
import { SkillPicker } from "@/modules/skills/components/skill-picker";
import { getProfileSkills } from "@/modules/skills/queries";
import { isIndonesianTimezone, localDate, PILOT_TIMEZONE } from "@/lib/time";
import { LocationForm } from "@/modules/workers/components/location-form";
import { UnavailabilityForm } from "@/modules/workers/components/unavailability-form";
import { WorkerSettingsForm } from "@/modules/workers/components/worker-settings-form";
import {
  getMyLocation,
  getMyUnavailability,
  getServiceAreas,
  getWorkerSettings,
} from "@/modules/workers/queries";

const dict = getDictionary();
const t = dict.dashboard;

export const metadata: Metadata = { title: t.title };

export default function DashboardPage() {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <DashboardContent />
      </Suspense>
    </section>
  );
}

async function DashboardContent() {
  const user = await requireUser("/dashboard");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");

  return (
    <div className="grid gap-8">
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          {interpolate(t.signedInAs, { email: user.email ?? "" })}
        </p>
        <ProfileAvatar
          path={profile.avatar_path}
          name={profile.display_name}
          size={80}
        />
        <ProfileBadges
          accountType={profile.account_type}
          isContactVerified={profile.contact_verified_at !== null}
          businessVerificationState={profile.business_verification_state}
          isClientEnabled={profile.is_client_enabled}
          isWorkerEnabled={profile.is_worker_enabled}
        />
        <div className="flex flex-wrap gap-4 text-sm">
          <Link
            href={`/profiles/${profile.id}`}
            className="underline underline-offset-4"
          >
            {dict.profiles.edit.viewPublic}
          </Link>
          {profile.is_worker_enabled ? (
            <Link
              href="/dashboard/listings"
              className="underline underline-offset-4"
            >
              {dict.listings.myTitle}
            </Link>
          ) : null}
          {profile.is_worker_enabled ? (
            <Link
              href="/dashboard/invitations"
              className="underline underline-offset-4"
            >
              {dict.invitations.inboxTitle}
            </Link>
          ) : null}
          {profile.is_client_enabled ? (
            <Link
              href="/dashboard/gigs"
              className="underline underline-offset-4"
            >
              {dict.gigs.myTitle}
            </Link>
          ) : null}
          <Link
            href="/dashboard/engagements"
            className="underline underline-offset-4"
          >
            {dict.engagements.listTitle}
          </Link>
          <Link
            href="/dashboard/conversations"
            className="underline underline-offset-4"
          >
            {dict.messaging.listTitle}
          </Link>
          <Link
            href="/dashboard/reports"
            className="underline underline-offset-4"
          >
            {dict.reports.myTitle}
          </Link>
          <Link
            href="/dashboard/blocks"
            className="underline underline-offset-4"
          >
            {dict.safety.blocks.title}
          </Link>
          <StaffLinks />
          <Link
            href="/account/update-password"
            className="underline underline-offset-4"
          >
            {t.changePassword}
          </Link>
        </div>
      </div>
      <ModerationNotices />
      <div className="grid gap-4">
        <h2 className="text-lg font-semibold">
          {profile.account_type === "business"
            ? dict.profiles.avatar.businessTitle
            : dict.profiles.avatar.title}
        </h2>
        <AvatarForm
          hasAvatar={profile.avatar_path !== null}
          isBusiness={profile.account_type === "business"}
        />
      </div>
      <div className="grid gap-4">
        <h2 className="text-lg font-semibold">{dict.skills.title}</h2>
        {profile.is_worker_enabled ? (
          <SkillPicker initialSkills={await getProfileSkills(profile.id)} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {dict.skills.workerOnly}
          </p>
        )}
      </div>
      {profile.is_worker_enabled ? (
        <WorkerSections profileId={profile.id} timezone={profile.timezone} />
      ) : null}
      <div className="grid gap-4">
        <h2 className="text-lg font-semibold">{dict.profiles.edit.title}</h2>
        <ProfileEditForm profile={profile} />
      </div>
    </div>
  );
}

async function WorkerSections({
  profileId,
  timezone,
}: {
  profileId: string;
  timezone: string;
}) {
  const tz = isIndonesianTimezone(timezone) ? timezone : PILOT_TIMEZONE;
  await connection(); // reads the clock after request data
  const now = new Date();
  const today = localDate(now, tz);
  const maxDate = localDate(new Date(now.getTime() + 365 * 86_400_000), tz);
  const [settings, location, areas, ranges] = await Promise.all([
    getWorkerSettings(profileId),
    getMyLocation(profileId),
    getServiceAreas(),
    getMyUnavailability(profileId, today),
  ]);
  return (
    <>
      <div className="grid gap-4">
        <h2 className="text-lg font-semibold">{dict.workers.settingsTitle}</h2>
        <WorkerSettingsForm
          settings={settings}
          hasLocation={location !== null}
        />
      </div>
      <div className="grid gap-4">
        <h2 className="text-lg font-semibold">{dict.workers.locationTitle}</h2>
        <LocationForm areas={areas} location={location} />
      </div>
      <div className="grid gap-4">
        <h2 className="text-lg font-semibold">{dict.unavailability.title}</h2>
        <UnavailabilityForm ranges={ranges} today={today} maxDate={maxDate} />
      </div>
    </>
  );
}

/** Staff see the moderation tools and their security page (OQ-22). */
async function StaffLinks() {
  const { isStaff } = await getStaffAccess();
  if (!isStaff) return null;
  return (
    <>
      <Link
        href="/dashboard/moderation"
        className="underline underline-offset-4"
      >
        {dict.moderation.title}
      </Link>
      <Link href="/dashboard/security" className="underline underline-offset-4">
        {dict.staff.securityTitle}
      </Link>
    </>
  );
}
