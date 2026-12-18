import Link from "next/link";
import { getDictionary } from "@/lib/i18n";

const t = getDictionary().notFound;

export default function NotFound() {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-4 px-4 py-16 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
      <p className="text-muted-foreground">{t.body}</p>
      <Link href="/" className="text-sm underline underline-offset-4">
        {t.home}
      </Link>
    </section>
  );
}
