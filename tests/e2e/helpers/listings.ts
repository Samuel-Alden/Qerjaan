import { expect, type Page, type TestInfo } from "@playwright/test";
import { confirmEmail, signUp, uniqueEmail } from "./users";

/** Signs up and onboards a worker-only profile. */
export async function newWorker(page: Page, testInfo: TestInfo, name: string) {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: name, client: false, worker: true },
  });
}

/** Sets the worker's service area and turns on in-person work. */
export async function setServiceArea(
  page: Page,
  area: { district: string; name: string; km: number },
) {
  await page.goto("/dashboard");
  await page.getByLabel("Kecamatan").selectOption(area.district);
  await page.getByLabel("Kelurahan").selectOption({ label: area.name });
  await page
    .getByLabel("Jarak tempuh maksimal")
    .selectOption({ label: `${area.km} km` });
  await page.getByRole("button", { name: "Simpan area layanan" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Area layanan Anda telah disimpan." }),
  ).toBeVisible();
  await page.getByRole("checkbox", { name: /Di lokasi/ }).check();
  await page.getByRole("button", { name: "Simpan pengaturan" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Pengaturan Anda telah disimpan." }),
  ).toBeVisible();
}

/** Creates and publishes a listing through the form. */
export async function publishListing(
  page: Page,
  l: {
    title: string;
    category: string;
    skill: string;
    mode: RegExp;
    price: string;
  },
) {
  await page.goto("/dashboard/listings/new");
  await page.getByLabel("Judul").fill(l.title);
  await page
    .getByLabel("Deskripsi")
    .fill("Layanan uji untuk pencarian, dengan deskripsi yang cukup panjang.");
  await page.getByLabel("Kategori").selectOption({ label: l.category });
  await page.getByRole("checkbox", { name: l.skill }).check();
  await page.getByRole("radio", { name: l.mode }).check();
  await page.getByRole("radio", { name: "Harga tetap", exact: true }).check();
  await page.getByLabel("Harga (Rp)").fill(l.price);
  await page.getByRole("button", { name: "Simpan dan terbitkan" }).click();
  await expect(page).toHaveURL(/\/dashboard\/listings\?done=published$/);
}
