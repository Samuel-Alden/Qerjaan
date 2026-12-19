import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { newWorker, setServiceArea } from "./helpers/listings";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

const rand = () => Math.random().toString(36).slice(2, 7);

/** A date `days` from now in WITA (UTC+8), as an input value. */
function witaDate(days: number, withTime = false): string {
  const iso = new Date(Date.now() + days * 86_400_000 + 8 * 3_600_000)
    .toISOString()
    .slice(0, 16);
  return withTime ? iso : iso.slice(0, 10);
}

async function addPlumbingSkill(page: Page) {
  await page.goto("/dashboard");
  await page.getByRole("searchbox", { name: "Cari keahlian" }).fill("pipa");
  await page
    .getByRole("button", { name: "Tambah Perbaikan pipa ringan" })
    .click();
  await page.getByRole("button", { name: "Simpan keahlian" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Keahlian Anda telah disimpan." }),
  ).toBeVisible();
}

async function newClient(page: Page, testInfo: TestInfo, name: string) {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: name, client: true, worker: false },
  });
}

test("a client finds nearby workers with reasons; unavailable dates hide a worker", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.slow(); // three accounts
  test.setTimeout(test.info().timeout * 2);

  // A worker in Sepinggan who travels up to 10 km.
  const near = `Dekat ${rand()}`;
  const workerContext = await browser.newContext({ baseURL });
  const worker = await workerContext.newPage();
  await newWorker(worker, testInfo, near);
  await addPlumbingSkill(worker);
  await setServiceArea(worker, {
    district: "Balikpapan Selatan",
    name: "Sepinggan",
    km: 10,
  });

  // A worker far to the north who travels only 5 km.
  const far = `Jauh ${rand()}`;
  const farContext = await browser.newContext({ baseURL });
  const farPage = await farContext.newPage();
  await newWorker(farPage, testInfo, far);
  await addPlumbingSkill(farPage);
  await setServiceArea(farPage, {
    district: "Balikpapan Utara",
    name: "Karang Joang",
    km: 5,
  });
  await farContext.close();

  // The client publishes an in-person gig in Sepinggan, 10 km.
  await newClient(page, testInfo, `Klien ${rand()}`);
  await page.goto("/dashboard/gigs/new");
  await page.getByLabel("Judul").fill(`Perbaiki keran ${rand()}`);
  await page
    .getByLabel("Deskripsi")
    .fill("Pekerjaan uji dengan deskripsi yang cukup panjang untuk lolos.");
  await page
    .getByLabel("Kategori")
    .selectOption({ label: "Rumah & perbaikan" });
  await page.getByRole("checkbox", { name: "Perbaikan pipa ringan" }).check();
  await page.getByRole("radio", { name: /^Di lokasi/ }).check();
  await page.getByRole("radio", { name: "Harga tetap", exact: true }).check();
  await page.getByLabel("Harga (Rp)").fill("150.000");
  await page.getByRole("radio", { name: "Paling lambat" }).check();
  await page.locator("#deadlineAt").fill(witaDate(3, true));
  await page.getByLabel("Kecamatan").selectOption("Balikpapan Selatan");
  await page.getByLabel("Kelurahan").selectOption({ label: "Sepinggan" });
  await page
    .getByLabel("Cari pekerja dalam jarak")
    .selectOption({ label: "10 km" });
  await page.getByRole("button", { name: "Simpan dan buka" }).click();
  await expect(page).toHaveURL(
    /\/dashboard\/gigs\/[0-9a-f-]{36}\?done=published$/,
  );

  await page.getByRole("link", { name: "Cari pekerja" }).click();
  await expect(page).toHaveURL(/\/workers$/);
  const card = page.getByTestId("candidate").filter({ hasText: near });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Cocok 1 dari 1 keahlian yang Anda minta");
  await expect(card).toContainText("Dalam radius 10 km Anda");
  await expect(card).toContainText("Tersedia pada waktu Anda");
  await expect(card).toContainText("Sekitar ≤ 5 km");
  // Out of range (own 5 km radius) and the client themselves never appear.
  await expect(
    page.getByTestId("candidate").filter({ hasText: far }),
  ).toHaveCount(0);
  // No exact figures: only bands.
  await expect(page.getByText(/\d+[.,]\d+\s?km/)).toHaveCount(0);
  const workersUrl = page.url();

  // The worker marks the whole period unavailable.
  await worker.goto("/dashboard");
  await worker.locator("#startsOn").fill(witaDate(0));
  await worker.locator("#endsOn").fill(witaDate(5));
  await worker.getByRole("button", { name: "Tambah tanggal" }).click();
  await expect(
    worker
      .getByRole("status")
      .filter({ hasText: "Tanggal tidak tersedia ditambahkan." }),
  ).toBeVisible();
  await expect(
    worker.getByRole("list", { name: "Tanggal tidak tersedia" }),
  ).toBeVisible();

  await page.goto(workersUrl);
  await expect(
    page.getByTestId("candidate").filter({ hasText: near }),
  ).toHaveCount(0);

  // Removing the range brings them back.
  await worker
    .getByRole("list", { name: "Tanggal tidak tersedia" })
    .getByRole("button")
    .click();
  await expect(
    worker
      .getByRole("status")
      .filter({ hasText: "Tanggal tidak tersedia dihapus." }),
  ).toBeVisible();
  await page.goto(workersUrl);
  await expect(
    page.getByTestId("candidate").filter({ hasText: near }),
  ).toBeVisible();
  await workerContext.close();
});
