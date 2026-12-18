import { expect, type Page, type TestInfo } from "@playwright/test";
import { confirmLinkFrom, waitForEmail } from "./mailpit";

export const PASSWORD = "rahasia123";

/** A unique address per test and browser project. */
export function uniqueEmail(testInfo: TestInfo): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `e2e-${testInfo.project.name}-${Date.now()}-${rand}@example.com`;
}

export async function signUp(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(password);
  await page.getByLabel("Ulangi kata sandi").fill(password);
  await page.getByRole("button", { name: "Daftar" }).click();
  // Sign-up hashes the password and sends an email: allow for a slow stack.
  await expect(page).toHaveURL(/\/check-email$/, { timeout: 15_000 });
}

/** Opens the confirmation link from the sign-up email; this signs the user in. */
export async function confirmEmail(page: Page, email: string) {
  const mail = await waitForEmail(email, "Konfirmasi email");
  await openEmailLink(page, confirmLinkFrom(mail));
  await expect(page).toHaveURL(/\/dashboard$/);
}

/** Email links open a page; only the explicit Continue click uses the token. */
export async function openEmailLink(page: Page, link: string) {
  await page.goto(link);
  await page.getByRole("button", { name: "Lanjutkan" }).click();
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
