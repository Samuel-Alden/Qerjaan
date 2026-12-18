import { expect, test, type Page } from "@playwright/test";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

async function newWorker(
  page: Page,
  testInfo: Parameters<typeof uniqueEmail>[0],
  name: string,
) {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: name, client: false, worker: true },
  });
}

const saved = (page: Page, text: string) =>
  expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();

test("a worker sets a service area manually, without GPS, and only the district is public", async ({
  page,
}, testInfo) => {
  await newWorker(page, testInfo, "Dewi Lokasi");

  // In-person work needs a location first.
  const physical = page.getByRole("checkbox", { name: /Di lokasi/ });
  await expect(physical).toBeDisabled();

  await page.getByLabel("Kecamatan").selectOption("Balikpapan Selatan");
  await page.getByLabel("Kelurahan").selectOption({ label: "Sepinggan" });
  await page
    .getByLabel("Jarak tempuh maksimal")
    .selectOption({ label: "25 km" });
  await page.getByRole("button", { name: "Simpan area layanan" }).click();
  await saved(page, "Area layanan Anda telah disimpan.");
  await expect(
    page.getByText("Saat ini: Sepinggan, Balikpapan Selatan · 25 km"),
  ).toBeVisible();

  await expect(physical).toBeEnabled();
  await physical.check();
  await page.getByRole("button", { name: "Simpan pengaturan" }).click();
  await saved(page, "Pengaturan Anda telah disimpan.");

  await page.getByRole("link", { name: "Lihat profil publik" }).click();
  await expect(page).toHaveURL(/\/profiles\/[0-9a-f-]{36}$/);
  const profile = page.getByRole("article");
  await expect(profile.getByText("Balikpapan Selatan")).toBeVisible();
  await expect(profile).toContainText(
    "Sedang menerima pekerjaan · Di lokasi, Jarak jauh",
  );
  // The chosen kelurahan is private.
  await expect(profile).not.toContainText("Sepinggan");

  // Deleting the location turns off in-person work and hides the area.
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Hapus lokasi" }).click();
  await saved(page, "Lokasi Anda telah dihapus.");
  await expect(physical).toBeDisabled();
  await page.goBack();
  await page.reload();
  await expect(page.getByRole("article")).not.toContainText(
    "Balikpapan Selatan",
  );
  await expect(page.getByRole("article")).toContainText(
    "Sedang menerima pekerjaan · Jarak jauh",
  );
});

test.describe("with GPS permission", () => {
  // A position inside Sepinggan, Balikpapan Selatan.
  test.use({
    geolocation: { latitude: -1.2435, longitude: 116.9195 },
    permissions: ["geolocation"],
  });

  test("the GPS button picks the nearest kelurahan without saving the position", async ({
    page,
  }, testInfo) => {
    await newWorker(page, testInfo, "Gita Gps");
    await page.getByRole("button", { name: "Gunakan lokasi saya" }).click();
    await expect(
      page.getByText(
        "Kelurahan terdekat: Sepinggan, Balikpapan Selatan. Periksa lalu simpan.",
      ),
    ).toBeVisible();
    await expect(page.getByLabel("Kecamatan")).toHaveValue(
      "Balikpapan Selatan",
    );
    await expect(
      page.getByLabel("Kelurahan").locator("option:checked"),
    ).toHaveText("Sepinggan");
    // Nothing is stored until the user saves.
    await expect(page.getByText(/Belum ada area layanan/)).toBeVisible();
    await page.getByRole("button", { name: "Simpan area layanan" }).click();
    await saved(page, "Area layanan Anda telah disimpan.");
  });
});

test.describe("with GPS permission denied", () => {
  test.use({ permissions: [] });

  test("denying GPS falls back to manual selection", async ({
    page,
  }, testInfo) => {
    await newWorker(page, testInfo, "Hani Manual");
    await page.getByRole("button", { name: "Gunakan lokasi saya" }).click();
    await expect(page.getByText(/Akses lokasi tidak diizinkan/)).toBeVisible();
    await expect(page.getByLabel("Kecamatan")).toBeEnabled();
  });
});
