import { defineConfig, devices } from "@playwright/test";

// Must match auth.site_url in supabase/config.jsonc: email links point there.
const PORT = 3000;
const baseURL = `http://localhost:${PORT}`;

/**
 * E2E runs against a production build (`next build` + `next start`), as the
 * Next.js docs recommend. Run `pnpm build` first.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  // Generous default wait: CI machines and parallel workers can be slow.
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `pnpm start --port ${PORT}`,
    url: baseURL,
    // Never reuse a running server (e.g. `pnpm dev` on port 3000): tests must
    // run against this production build. A busy port fails fast instead.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
