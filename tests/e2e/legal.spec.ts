import { expect, test } from "@playwright/test";
import { clearLegalAcceptance } from "./helpers/staff";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

test("policy pages are public and linked from the footer", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("navigation", { name: "Kebijakan" });
  for (const [link, heading] of [
    ["Syarat & Ketentuan", "Syarat & Ketentuan"],
    ["Kebijakan Privasi", "Kebijakan Privasi"],
    ["Panduan keselamatan", "Panduan keselamatan"],
    ["Layanan terlarang", "Layanan terlarang"],
  ]) {
    await footer.getByRole("link", { name: link }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: heading }),
    ).toBeVisible();
    // Next.js keeps the previous page mounted (hidden): only the visible one.
    await expect(
      page.getByText(/Draf, menunggu tinjauan hukum/).filter({ visible: true }),
    ).toBeVisible();
  }
  await expect(
    page.getByText(/Kategori yang dibatasi atau dilarang/),
  ).toBeVisible();
});

test("onboarding needs the terms; an older account accepts once before the dashboard", async ({
  page,
}, testInfo) => {
  test.slow();
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, { onboardAs: null });

  // The server refuses a profile without the terms checkbox.
  await page.getByRole("radio", { name: "Individu" }).check();
  await page.getByLabel("Nama tampilan").fill("Pengguna Syarat");
  await page
    .getByRole("checkbox", { name: /berusia 18 tahun atau lebih/ })
    .check();
  await page.getByRole("button", { name: "Buat profil" }).click();
  await expect(
    page.getByText(
      "Anda perlu menyetujui Syarat & Ketentuan dan Kebijakan Privasi.",
    ),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page
    .getByRole("checkbox", { name: /berusia 18 tahun atau lebih/ })
    .check();
  await page
    .getByRole("checkbox", { name: /menyetujui Syarat & Ketentuan/ })
    .check();
  await page.getByRole("button", { name: "Buat profil" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("button", { name: "Simpan perubahan" }).first(),
  ).toBeVisible();

  // An account without the current acceptance is asked once.
  await clearLegalAcceptance(email);
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", {
      name: "Syarat & Kebijakan Privasi diperbarui",
    }),
  ).toBeVisible();
  await page
    .getByRole("checkbox", { name: /menyetujui Syarat & Ketentuan/ })
    .check();
  await page.getByRole("button", { name: "Setujui dan lanjutkan" }).click();
  // The URL is /dashboard already: wait for the accept screen to go away.
  await expect(
    page.getByRole("button", { name: "Simpan perubahan" }).first(),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Simpan perubahan" }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Syarat & Kebijakan Privasi diperbarui",
    }),
  ).toHaveCount(0);
});
