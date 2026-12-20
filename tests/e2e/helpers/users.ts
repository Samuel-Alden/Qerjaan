import { appendFileSync, mkdirSync } from "node:fs";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { confirmLinkFrom, waitForEmail } from "./mailpit";

export const PASSWORD = "rahasia123";

/** A unique address per test and browser project. */
export function uniqueEmail(testInfo: TestInfo): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `e2e-${testInfo.project.name}-${Date.now()}-${rand}@example.com`;
}

/**
 * Each test user gets its own visitor IP (header), as real visitors would:
 * locally there is no hosting provider to set one, and the app's per-IP
 * sign-in limits (M20) would otherwise count every test together.
 */
export async function giveOwnIp(page: Page) {
  const n = () => Math.floor(Math.random() * 250) + 1;
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `198.18.${n()}.${n()}`,
  });
}

/** TEMPORARY (M20 CI debugging): record what the browser does in CI. */
const debugged = new WeakSet<Page>();
function debugInCi(page: Page) {
  if (!process.env.CI || debugged.has(page)) return;
  debugged.add(page);
  mkdirSync("test-results", { recursive: true });
  const log = (line: string) =>
    appendFileSync(
      "test-results/browser-debug.log",
      `${new Date().toISOString()} ${line}\n`,
    );
  page.on("console", (m) => log(`[browser ${m.type()}] ${m.text()}`));
  page.on("pageerror", (e) => log(`[pageerror] ${e.message}`));
  page.on("request", (r) => {
    if (!r.url().includes("/_next/static/"))
      log(`[request] ${r.method()} ${r.url()}`);
  });
  page.on("requestfailed", (r) =>
    log(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`),
  );
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) log(`[navigated] ${f.url()}`);
  });
}

export async function signUp(page: Page, email: string, password = PASSWORD) {
  debugInCi(page);
  await giveOwnIp(page);
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(password);
  await page.getByLabel("Ulangi kata sandi").fill(password);
  if (process.env.CI) {
    const state = await page.evaluate(() => {
      const b = [...document.querySelectorAll("button")].find(
        (x) => x.textContent?.trim() === "Daftar",
      );
      const f = b?.form;
      return {
        buttonForm: b?.getAttribute("form"),
        formFound: !!f,
        formId: f?.id,
        token: (
          f?.querySelector("input[name=captchaToken]") as HTMLInputElement
        )?.value?.length,
      };
    });
    appendFileSync(
      "test-results/browser-debug.log",
      `${new Date().toISOString()} [before-click] ${JSON.stringify(state)}\n`,
    );
  }
  if (process.env.CI) {
    await page
      .exposeFunction("__qjLog", (line: string) =>
        appendFileSync(
          "test-results/browser-debug.log",
          `${new Date().toISOString()} [watch] ${line}\n`,
        ),
      )
      .catch(() => {});
    await page.evaluate(() => {
      const w = window as unknown as { __qjLog: (s: string) => void };
      const b = [...document.querySelectorAll("button")].find(
        (x) => x.textContent?.trim() === "Daftar",
      )!;
      const tok = () =>
        (b.form?.querySelector("input[name=captchaToken]") as HTMLInputElement)
          ?.value.length;
      new MutationObserver(() =>
        w.__qjLog(`disabled=${b.disabled} token=${tok()}`),
      ).observe(b, { attributes: true });
      b.form?.addEventListener(
        "submit",
        (e) => w.__qjLog(`submit event defaultPrevented=${e.defaultPrevented}`),
        true,
      );
      b.addEventListener("click", () =>
        w.__qjLog(`click disabled=${b.disabled} token=${tok()}`),
      );
    });
  }
  await page.getByRole("button", { name: "Daftar" }).click();
  if (process.env.CI) {
    await page.waitForTimeout(3000);
    if (page.url().endsWith("/sign-up")) {
      const r = await page.evaluate(() => {
        const b = [...document.querySelectorAll("button")].find(
          (x) => x.textContent?.trim() === "Daftar",
        ) as HTMLButtonElement;
        const before = `disabled=${b.disabled}`;
        b.form?.requestSubmit(b);
        return before;
      });
      appendFileSync(
        "test-results/browser-debug.log",
        `${new Date().toISOString()} [after-click] still on sign-up, ${r}; requestSubmit sent\n`,
      );
    }
  }
  // Sign-up hashes the password and sends an email; the first one after the
  // server starts also loads cold server code. Allow for a slow stack, and give
  // the test itself the same extra time, or its own 30 s limit ends it first.
  test.info().setTimeout(test.info().timeout + 30_000);
  await expect(page).toHaveURL(/\/check-email$/, { timeout: 30_000 });
}

/**
 * Opens the confirmation link from the sign-up email (this signs the user in)
 * and, unless told not to, completes onboarding with an individual profile.
 */
export async function confirmEmail(
  page: Page,
  email: string,
  { onboardAs }: { onboardAs?: OnboardingInput | null } = {},
) {
  const mail = await waitForEmail(email, "Konfirmasi email");
  await openEmailLink(page, confirmLinkFrom(mail));
  await expect(page).toHaveURL(/\/onboarding$/);
  if (onboardAs !== null) {
    await onboard(page, onboardAs ?? { displayName: "Pengguna Uji" });
  }
}

export type OnboardingInput = {
  accountType?: "individual" | "business";
  displayName: string;
  client?: boolean;
  worker?: boolean;
};

/** Fills and submits the onboarding form; lands on the dashboard. */
export async function onboard(page: Page, input: OnboardingInput) {
  const accountType = input.accountType ?? "individual";
  await page
    .getByRole("radio", {
      name: accountType === "business" ? "Bisnis" : "Individu",
    })
    .check();
  await page
    .getByLabel(accountType === "business" ? "Nama bisnis" : "Nama tampilan")
    .fill(input.displayName);
  await page
    .getByRole("checkbox", { name: /Saya ingin mencari bantuan/ })
    .setChecked(input.client ?? true);
  await page
    .getByRole("checkbox", { name: /Saya ingin menawarkan jasa/ })
    .setChecked(input.worker ?? false);
  await page
    .getByRole("checkbox", { name: /berusia 18 tahun atau lebih/ })
    .check();
  await page
    .getByRole("checkbox", { name: /menyetujui Syarat & Ketentuan/ })
    .check();
  await page.getByRole("button", { name: "Buat profil" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  // Next.js keeps the onboarding page mounted but hidden, and it has fields with
  // the same labels as the dashboard. Wait until the dashboard's own profile form
  // has streamed in, so later lookups cannot latch onto the hidden fields.
  await expect(
    page.getByRole("button", { name: "Simpan perubahan" }).first(),
  ).toBeVisible();
}

/** Email links open a page; only the explicit Continue click uses the token. */
export async function openEmailLink(page: Page, link: string) {
  await page.goto(link);
  await page.getByRole("button", { name: "Lanjutkan" }).click();
  // The link's own URL ends in `next=/...`, so URL checks made before the
  // action finishes would match the confirm page itself. Wait until it leaves.
  await page.waitForURL((url) => url.pathname !== "/auth/confirm");
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi").fill(password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/$/);
}
