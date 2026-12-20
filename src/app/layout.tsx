import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { getDictionary, interpolate } from "@/lib/i18n";
import { UserMenu } from "@/modules/identity/components/user-menu";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const dict = getDictionary();

export const metadata: Metadata = {
  // "Qerjaan" is the working name until PRD open decision #1 is settled.
  title: dict.app.name,
  description: dict.app.description,
};

// Build-time year keeps the shell static under Cache Components.
const buildYear = new Date().getUTCFullYear();

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:ring-2 focus:ring-ring"
        >
          {dict.nav.skipToContent}
        </a>
        <header className="border-b">
          <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
            <Link
              href="/"
              className="rounded-sm text-lg font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {dict.app.name}
            </Link>
            <nav className="flex items-center gap-4">
              <Link
                href="/listings"
                className="text-sm underline-offset-4 hover:underline"
              >
                {dict.nav.browse}
              </Link>
              {/* Reads the session, so it streams in behind the static header. */}
              <Suspense
                fallback={<div className="h-8 w-32" aria-hidden="true" />}
              >
                <UserMenu />
              </Suspense>
            </nav>
          </div>
        </header>
        <main id="main" className="flex flex-1 flex-col">
          {children}
        </main>
        <footer className="border-t">
          <div className="mx-auto w-full max-w-5xl px-4 py-6 text-sm text-muted-foreground sm:px-6">
            <nav
              aria-label={dict.footer.policies}
              className="mb-2 flex flex-wrap gap-4"
            >
              <Link href="/terms" className="underline underline-offset-4">
                {dict.legal.links.terms}
              </Link>
              <Link href="/privacy" className="underline underline-offset-4">
                {dict.legal.links.privacy}
              </Link>
              <Link href="/safety" className="underline underline-offset-4">
                {dict.legal.links.safety}
              </Link>
              <Link
                href="/prohibited-services"
                className="underline underline-offset-4"
              >
                {dict.legal.links.prohibited}
              </Link>
            </nav>
            <p>
              {interpolate(dict.footer.copyright, {
                year: buildYear,
                name: dict.app.name,
              })}
            </p>
            <p>
              <a
                href="https://www.openstreetmap.org/copyright"
                className="underline underline-offset-4"
                rel="noopener noreferrer"
                target="_blank"
              >
                {dict.footer.mapData}
              </a>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
