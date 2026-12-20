import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import { formatDateTime, PILOT_TIMEZONE } from "@/lib/time";
import { ConversationReader } from "@/modules/moderation/components/conversation-reader";
import { ModerationForm } from "@/modules/moderation/components/moderation-form";
import { StaffGate } from "@/modules/moderation/components/staff-gate";
import { getReport, type ReportDetail } from "@/modules/moderation/queries";

const dict = getDictionary();
const t = dict.moderation;

export const metadata: Metadata = { title: t.title };

export default function ReportPage({
  params,
}: PageProps<"/dashboard/moderation/[id]">) {
  return (
    <section className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-10 sm:px-6">
      <Link
        href="/dashboard/moderation"
        className="text-sm underline underline-offset-4"
      >
        {t.report.back}
      </Link>
      <Suspense
        fallback={<p className="text-muted-foreground">{dict.nav.loading}</p>}
      >
        <StaffGate next="/dashboard/moderation">
          <Detail params={params} />
        </StaffGate>
      </Suspense>
    </section>
  );
}

/** Public page of the reported thing, where one exists. */
function targetHref(r: ReportDetail): string | null {
  switch (r.targetType) {
    case "profile":
      return `/profiles/${r.targetId}`;
    case "listing":
      return `/listings/${r.targetId}`;
    case "review":
      return r.targetProfile ? `/profiles/${r.targetProfile.id}` : null;
    default:
      return null;
  }
}

async function Detail({
  params,
}: {
  params: PageProps<"/dashboard/moderation/[id]">["params"];
}) {
  const { id } = await params;
  const r = await getReport(id);
  if (!r) notFound();
  const href = targetHref(r);
  const state = r.targetState;
  const hideable = ["listing", "gig", "message", "review"].includes(
    r.targetType,
  );
  const base = { reportId: r.id };
  const open = r.status === "open" || r.status === "in_review";

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {dict.reports.categories[r.category]} ·{" "}
          {dict.reports.what[r.targetType]}
        </h1>
        <p className="text-sm text-muted-foreground">
          {dict.reports.status[r.status]} ·{" "}
          {formatDateTime(r.createdAt, PILOT_TIMEZONE)}
        </p>
      </header>

      <dl className="grid gap-3 text-sm">
        <div>
          <dt className="font-medium">{t.report.reporter}</dt>
          <dd>{r.reporter?.display_name ?? "—"}</dd>
        </div>
        <div>
          <dt className="font-medium">{t.report.owner}</dt>
          <dd>
            {r.targetProfile ? (
              <>
                {r.targetProfile.display_name} ({r.targetProfile.status}) ·{" "}
                {interpolate(t.report.ownerHistory, {
                  total: String(r.targetProfile.reports_total),
                  actioned: String(r.targetProfile.reports_actioned),
                })}
                {r.targetProfile.is_staff ? ` · ${t.report.staffOwner}` : ""}
              </>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div>
          <dt className="font-medium">{t.report.description}</dt>
          <dd className="whitespace-pre-wrap break-words">
            {r.description ?? t.report.noDescription}
          </dd>
        </div>
        <div>
          <dt className="font-medium">{t.report.snapshot}</dt>
          <dd>
            <pre className="whitespace-pre-wrap break-words rounded-md bg-muted p-2 text-xs">
              {JSON.stringify(r.snapshot, null, 2)}
            </pre>
          </dd>
        </div>
        <div>
          <dt className="font-medium">{t.report.state}</dt>
          <dd>
            {!state.exists
              ? t.report.missing
              : [
                  typeof state.status === "string" ? state.status : null,
                  typeof state.is_hidden === "boolean"
                    ? state.is_hidden
                      ? t.report.hidden
                      : t.report.visible
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
            {href ? (
              <>
                {" · "}
                <Link href={href} className="underline underline-offset-4">
                  {t.report.viewTarget}
                </Link>
              </>
            ) : null}
          </dd>
        </div>
      </dl>

      <section className="grid gap-3">
        {r.status === "open" ? (
          <ModerationForm
            op="status"
            fields={{ ...base, to: "in_review" }}
            label={t.actions.take}
          />
        ) : null}
        {r.status === "in_review" ? (
          <ModerationForm
            op="status"
            fields={{ ...base, to: "open" }}
            label={t.actions.release}
          />
        ) : null}

        {hideable && state.exists ? (
          <ModerationForm
            op={state.is_hidden ? "unhide" : "hide"}
            fields={{ ...base, targetType: r.targetType, targetId: r.targetId }}
            category={r.category}
            label={state.is_hidden ? t.actions.unhide : t.actions.hide}
            destructive={!state.is_hidden}
          />
        ) : null}

        {r.targetType === "engagement" && state.status === "under_review" ? (
          <div className="grid gap-2">
            <h2 className="font-semibold">{t.actions.resolveTitle}</h2>
            {(["restore", "complete", "cancel"] as const).map((o) => (
              <ModerationForm
                key={o}
                op="resolve"
                fields={{ ...base, engagementId: r.targetId, outcome: o }}
                label={t.actions[o]}
                destructive={o === "cancel"}
              />
            ))}
          </div>
        ) : null}

        {r.frozenEngagements.length > 0 ? (
          <div className="grid gap-2">
            <h2 className="font-semibold">{t.actions.frozenTitle}</h2>
            {r.frozenEngagements.map((f) => (
              <div key={f.id} className="grid gap-2">
                <p className="text-sm">
                  {interpolate(t.actions.frozenWith, {
                    name: f.other_display_name,
                    status: f.status_before_review ?? "—",
                  })}
                </p>
                {(["restore", "complete", "cancel"] as const).map((o) => (
                  <ModerationForm
                    key={o}
                    op="resolve"
                    fields={{ ...base, engagementId: f.id, outcome: o }}
                    label={t.actions[o]}
                    destructive={o === "cancel"}
                  />
                ))}
              </div>
            ))}
          </div>
        ) : null}

        {r.targetProfile && !r.targetProfile.is_staff ? (
          r.targetProfile.status === "suspended" ? (
            <ModerationForm
              op="reinstate"
              fields={{ ...base, profileId: r.targetProfile.id }}
              category={r.category}
              label={t.actions.reinstate}
            />
          ) : r.targetProfile.status === "active" ? (
            <ModerationForm
              op="suspend"
              fields={{ ...base, profileId: r.targetProfile.id }}
              category={r.category}
              label={t.actions.suspend}
              destructive
            />
          ) : null
        ) : null}

        <ModerationForm op="note" fields={base} label={t.actions.note} />

        {open ? (
          <>
            <ModerationForm
              op="status"
              fields={{ ...base, to: "actioned" }}
              label={t.actions.actioned}
            />
            <ModerationForm
              op="status"
              fields={{ ...base, to: "dismissed" }}
              label={t.actions.dismissed}
            />
          </>
        ) : null}
      </section>

      {r.targetType === "message" || r.targetType === "engagement" ? (
        <section className="grid gap-2">
          <h2 className="font-semibold">{t.actions.readTitle}</h2>
          <ConversationReader reportId={r.id} />
        </section>
      ) : null}

      <section className="grid gap-2">
        <h2 className="font-semibold">{t.report.history}</h2>
        {r.actions.length === 0 ? (
          <p className="text-sm">{t.report.noHistory}</p>
        ) : (
          <ol className="grid gap-2 text-sm">
            {r.actions.map((a, i) => (
              <li key={i} className="rounded-md border p-2">
                <span className="font-medium">
                  {t.actions.actionLabels[a.action]}
                </span>
                {a.byMe ? ` · ${t.report.byMe}` : ""} ·{" "}
                {formatDateTime(a.createdAt, PILOT_TIMEZONE)}
                <p className="whitespace-pre-wrap break-words">{a.reason}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
