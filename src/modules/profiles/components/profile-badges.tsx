import { getDictionary } from "@/lib/i18n";

const t = getDictionary().profiles;

const badgeClass =
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium";

/**
 * Trust badges. Wording is product-policy controlled
 * (SECURITY_AND_PRIVACY §11): contact verification is never presented as
 * identity verification, and businesses are "unverified" unless staff
 * actually verified them.
 */
export function ProfileBadges({
  accountType,
  isContactVerified,
  businessVerificationState,
  isClientEnabled,
  isWorkerEnabled,
}: {
  accountType: "individual" | "business";
  isContactVerified: boolean;
  businessVerificationState: string | null;
  isClientEnabled: boolean;
  isWorkerEnabled: boolean;
}) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Status profil">
      <li className={badgeClass}>{t.accountType[accountType]}</li>
      {isContactVerified ? (
        <li className={badgeClass}>
          <span aria-hidden="true">✓</span> {t.badges.emailVerified}
        </li>
      ) : null}
      {accountType === "business" ? (
        <li className={badgeClass}>
          {businessVerificationState === "verified" ? (
            <>
              <span aria-hidden="true">✓</span> {t.badges.businessVerified}
            </>
          ) : (
            t.badges.businessUnverified
          )}
        </li>
      ) : null}
      {isClientEnabled ? (
        <li className={badgeClass}>{t.capabilities.clientBadge}</li>
      ) : null}
      {isWorkerEnabled ? (
        <li className={badgeClass}>{t.capabilities.workerBadge}</li>
      ) : null}
    </ul>
  );
}
