import { expect, test } from "@playwright/test";
import {
  confirmEmail,
  onboard,
  signOut,
  signUp,
  uniqueEmail,
} from "./helpers/users";

test("a new account must onboard and attest 18+ before using the app", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, { onboardAs: null });

  // The dashboard sends users without a profile to onboarding.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/onboarding$/);

  // Submitting without the attestation is rejected by the server.
  await page.getByLabel("Nama tampilan").fill("Sari");
  await page.getByRole("button", { name: "Buat profil" }).click();
  await expect(
    page.getByText(
      "Anda harus berusia 18 tahun atau lebih untuk menggunakan Qerjaan.",
    ),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/onboarding$/);

  await onboard(page, {
    displayName: "Sari Wulandari",
    client: true,
    worker: true,
  });

  const badges = page.getByRole("list", { name: "Status profil" });
  await expect(badges).toContainText("Individu");
  await expect(badges).toContainText("Email terverifikasi");
  await expect(badges).toContainText("Mencari bantuan");
  await expect(badges).toContainText("Menawarkan jasa");

  // Onboarding cannot be repeated.
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("a business profile is shown as not verified, publicly too", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: {
      accountType: "business",
      displayName: "Toko Maju Jaya",
      worker: true,
    },
  });

  await expect(page.getByRole("list", { name: "Status profil" })).toContainText(
    "Bisnis belum diverifikasi",
  );

  await page.getByRole("link", { name: "Lihat profil publik" }).click();
  await expect(page).toHaveURL(/\/profiles\/[0-9a-f-]{36}$/);
  const profileUrl = page.url();

  // Signed-out visitors see the public profile without private details.
  await page.goto("/");
  await signOut(page).catch(() => undefined);
  await page.context().clearCookies();
  await page.goto(profileUrl);
  await expect(
    page.getByRole("heading", { name: "Toko Maju Jaya" }),
  ).toBeVisible();
  const badges = page.getByRole("list", { name: "Status profil" });
  await expect(badges).toContainText("Bisnis");
  await expect(badges).toContainText("Bisnis belum diverifikasi");
  await expect(badges).not.toContainText("Bisnis terverifikasi");
  await expect(page.getByText(/Bergabung sejak/)).toBeVisible();
  await expect(page.getByText(email)).toHaveCount(0);
});

test("a user can edit their profile and capabilities", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: "Budi", client: true, worker: true },
  });

  await page.getByLabel("Nama tampilan").fill("Budi Santoso");
  await page
    .getByLabel("Tentang Anda")
    .fill("Tukang kebun berpengalaman 10 tahun.");
  await page
    .getByRole("checkbox", { name: /Saya ingin mencari bantuan/ })
    .uncheck();
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(page.locator("form").getByRole("status")).toHaveText(
    "Profil Anda telah disimpan.",
  );

  await page.getByRole("link", { name: "Lihat profil publik" }).click();
  await expect(page).toHaveURL(/\/profiles\/[0-9a-f-]{36}$/);
  // Next.js keeps the previous page mounted but hidden, so scope to the profile.
  const profile = page.getByRole("article");
  await expect(
    page.getByRole("heading", { name: "Budi Santoso" }),
  ).toBeVisible();
  await expect(
    profile.getByText("Tukang kebun berpengalaman 10 tahun."),
  ).toBeVisible();
  const badges = page.getByRole("list", { name: "Status profil" });
  await expect(badges).toContainText("Menawarkan jasa");
  await expect(badges).not.toContainText("Mencari bantuan");
});

test("profile edits are validated on the server", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email);

  await page.getByLabel("Nama tampilan").fill("B");
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(
    page.getByText("Nama harus 2 sampai 80 karakter."),
  ).toBeVisible();
});

test("unknown or malformed profile ids show not found", async ({ page }) => {
  for (const id of ["00000000-0000-4000-8000-000000000000", "not-a-uuid"]) {
    await page.goto(`/profiles/${id}`);
    await expect(
      page.getByRole("heading", { name: "Halaman tidak ditemukan" }),
    ).toBeVisible();
    // Streamed pages keep HTTP 200 (Next.js docs), so search engines are told
    // not to index the not-found result instead. Next.js may emit the tag in
    // both <head> and the streamed body; every copy must say noindex.
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
      "content",
      /noindex/,
    );
  }
});
