import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";

const dict = getDictionary();

export default function HomePage() {
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-6 px-4 py-16 sm:px-6 sm:py-24">
      <p className="text-sm font-medium text-muted-foreground">
        {interpolate(dict.home.pilotArea, { city: "Balikpapan" })}
      </p>
      <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
        {dict.home.heading}
      </h1>
      <p className="max-w-xl text-lg text-muted-foreground">
        {dict.home.intro}
      </p>
      <div>
        <Button asChild>
          <Link href="/listings">{dict.home.browse}</Link>
        </Button>
      </div>
    </section>
  );
}
