import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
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

  return (
    <nav aria-label="Akun" className="flex items-center gap-2">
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
