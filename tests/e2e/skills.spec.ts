import { expect, test } from "@playwright/test";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

test("a worker finds skills by synonym or typo, saves them, and they appear publicly", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: "Bayu Tukang", client: false, worker: true },
  });

  const search = page.getByRole("searchbox", { name: "Cari keahlian" });

  // A synonym maps to the canonical skill (SK-02).
  await search.fill("ledeng");
  const plumbing = page.getByRole("button", {
    name: "Tambah Perbaikan pipa ringan",
  });
  await expect(plumbing).toBeVisible();
  await expect(page.getByText('cocok dengan "ledeng"')).toBeVisible();
  await plumbing.click();

  // Typos still find the skill.
  await search.fill("fotgrafi");
  await page.getByRole("button", { name: "Tambah Fotografi" }).click();

  // Licensed work is not offered.
  await search.fill("listrik");
  await expect(page.getByText("Tidak ada keahlian yang cocok.")).toBeVisible();

  const selected = page.getByRole("list", { name: "Keahlian terpilih" });
  await expect(selected).toContainText("Perbaikan pipa ringan");
  await expect(selected).toContainText("Fotografi");
  await page.getByRole("button", { name: "Simpan keahlian" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Keahlian Anda telah disimpan." }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Lihat profil publik" }).click();
  await expect(page).toHaveURL(/\/profiles\/[0-9a-f-]{36}$/);
  const profileUrl = page.url();
  const publicSkills = page
    .getByRole("article")
    .getByRole("region", { name: "Keahlian" });
  await expect(publicSkills).toContainText("Perbaikan pipa ringan");
  await expect(publicSkills).toContainText("Fotografi");

  // Removing a skill and saving updates the public profile.
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Hapus Fotografi" }).click();
  await page.getByRole("button", { name: "Simpan keahlian" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Keahlian Anda telah disimpan." }),
  ).toBeVisible();
  await page.goto(profileUrl);
  await expect(
    page.getByRole("article").getByRole("region", { name: "Keahlian" }),
  ).not.toContainText("Fotografi");
});

test("only worker profiles can choose skills", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: "Citra Klien", client: true, worker: false },
  });
  await expect(
    page.getByRole("searchbox", { name: "Cari keahlian" }),
  ).toHaveCount(0);
  await expect(page.getByText(/untuk memilih keahlian/)).toBeVisible();
});
