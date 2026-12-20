import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { formatDateTime, PILOT_TIMEZONE } from "@/lib/time";
import { markModerationNoticesRead } from "../actions";
import { getMyModerationNotices } from "../queries";

const dict = getDictionary();
const t = dict.moderation.notices;

/** Moderation outcomes for the signed-in user (unread first shown in bold). */
export async function ModerationNotices() {
  const notices = await getMyModerationNotices();
  if (notices.length === 0) return null;
  const unread = notices.some((n) => !n.isRead);
  return (
    <section className="grid gap-2" aria-labelledby="moderation-notices">
      <h2 id="moderation-notices" className="text-lg font-semibold">
        {t.title}
      </h2>
      <ul className="grid gap-2 text-sm">
        {notices.map((n) => (
          <li
            key={n.id}
            className={`rounded-lg border p-3 ${n.isRead ? "" : "font-medium"}`}
          >
            {interpolate(t[n.type], {
              what: n.targetType ? dict.reports.what[n.targetType] : "",
              category: n.category ? dict.reports.categories[n.category] : "",
            })}
            <span className="block text-xs font-normal text-muted-foreground">
              {formatDateTime(n.createdAt, PILOT_TIMEZONE)}
            </span>
          </li>
        ))}
      </ul>
      {unread ? (
        <form action={markModerationNoticesRead}>
          <Button type="submit" variant="outline" size="sm">
            {t.markRead}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
