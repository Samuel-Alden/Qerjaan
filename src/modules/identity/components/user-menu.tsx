import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { NotificationBell } from "@/modules/notifications/components/notification-bell";
import { countMyUnreadNotifications } from "@/modules/notifications/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import { signOut } from "../actions";
import { getCurrentUser } from "../queries";

const t = getDictionary().nav;

/** Header sign-in state. Reads the session: render inside <Suspense>. */
export async function UserMenu() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <nav aria-label="Akun" className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href="/sign-in">{t.signIn}</Link>
        </Button>
        <Button asChild size="sm">
          <Link href="/sign-up">{t.signUp}</Link>
        </Button>
      </nav>
    );
  }

  // The bell is optional: a failure here must not break the header.
  const profile = await getMyProfile().catch(() => null);
  const unread = profile ? await countMyUnreadNotifications() : 0;

  return (
    <nav aria-label="Akun" className="flex items-center gap-2">
      {profile ? (
        // Remounts when the server count changes (e.g. after marking read).
        <NotificationBell
          key={unread}
          profileId={profile.id}
          initialCount={unread}
        />
      ) : null}
      <Button asChild variant="ghost" size="sm">
        <Link href="/dashboard">{t.dashboard}</Link>
      </Button>
      <form action={signOut}>
        <Button type="submit" variant="outline" size="sm">
          {t.signOut}
        </Button>
      </form>
    </nav>
  );
}
