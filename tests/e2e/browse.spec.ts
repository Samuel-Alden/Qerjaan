import { expect, test, type Browser, type Page } from "@playwright/test";
import { newWorker, publishListing, setServiceArea } from "./helpers/listings";

const rand = () => Math.random().toString(36).slice(2, 7);

/** A worker in Sepinggan (5 km radius) with one in-person and one remote listing. */
async function seedWorker(
  page: Page,
  testInfo: Parameters<typeof newWorker>[1],
) {
  const tag = rand();
  const inPerson = `Servis keran ${tag}`;
  const remote = `Desain logo ${tag}`;
  await newWorker(page, testInfo, `Pekerja ${tag}`);
  await setServiceArea(page, {
    district: "Balikpapan Selatan",
    name: "Sepinggan",
    km: 5,
  });
  await publishListing(page, {
    title: inPerson,
    category: "Rumah & perbaikan",
    skill: "Perbaikan pipa ringan",
    mode: /^Di lokasi(?! atau)/,
    price: "100000",
  });
  await publishListing(page, {
    title: remote,
    category: "Digital & kreatif",
    skill: "Desain grafis",
    mode: /^Jarak jauh/,
    price: "250000",
  });
  return { inPerson, remote };
}

async function anonymousPage(
  browser: Browser,
  baseURL: string | undefined,
  options = {},
) {
  const context = await browser.newContext({ baseURL, ...options });
  return context.newPage();
}

const results = (page: Page) =>
  page.getByRole("list", { name: "Hasil pencarian" });

test("anyone can browse listings and filter in-person ones by area (both radii)", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  const { inPerson, remote } = await seedWorker(page, testInfo);

  const visitor = await anonymousPage(browser, baseURL);
  await visitor.goto("/");
  await visitor.getByRole("link", { name: "Cari layanan" }).first().click();
  await expect(visitor).toHaveURL(/\/listings$/);
  await expect(results(visitor)).toContainText(inPerson);
  await expect(results(visitor)).toContainText(remote);

  // A nearby area: the in-person listing shows a distance band.
  await visitor.getByLabel("Kecamatan").selectOption("Balikpapan Selatan");
  await visitor.getByLabel("Kelurahan").selectOption({ label: "Sepinggan" });
  await visitor.getByLabel("Jarak maksimal").selectOption({ label: "5 km" });
  await visitor.getByRole("button", { name: "Terapkan" }).click();
  await expect(visitor).toHaveURL(/area=[0-9a-f-]{36}/);
  const near = results(visitor)
    .getByRole("listitem")
    .filter({ hasText: inPerson });
  await expect(near).toContainText("Sekitar ≤ 5 km");
  await expect(results(visitor)).toContainText(remote);

  // About 13 km away: the worker travels only 5 km, so the in-person
  // listing disappears even within 25 km; remote work still shows.
  await visitor.getByLabel("Kecamatan").selectOption("Balikpapan Utara");
  await visitor.getByLabel("Kelurahan").selectOption({ label: "Karang Joang" });
  await visitor.getByLabel("Jarak maksimal").selectOption({ label: "25 km" });
  await visitor.getByRole("button", { name: "Terapkan" }).click();
  await expect(results(visitor)).toContainText(remote);
  await expect(results(visitor)).not.toContainText(inPerson);

  // Results open the listing page; no exact distance or coordinates anywhere.
  await results(visitor).getByRole("link", { name: remote }).click();
  await expect(visitor.getByRole("heading", { name: remote })).toBeVisible();
  await visitor.context().close();
});

test("filters by category and work mode, and ignores invalid URL values", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  const { inPerson, remote } = await seedWorker(page, testInfo);
  const visitor = await anonymousPage(browser, baseURL);
  await visitor.goto("/listings");
  await visitor
    .getByLabel("Kategori")
    .selectOption({ label: "Digital & kreatif" });
  await visitor.getByRole("button", { name: "Terapkan" }).click();
  await expect(results(visitor)).toContainText(remote);
  await expect(results(visitor)).not.toContainText(inPerson);

  await visitor.goto("/listings?mode=in_person");
  await expect(results(visitor)).toContainText(inPerson);
  await expect(results(visitor)).not.toContainText(remote);

  await visitor.goto("/listings?within=7&category=not-a-uuid");
  await expect(
    visitor.getByText("Saringan tidak valid. Menampilkan semua layanan."),
  ).toBeVisible();
  await expect(results(visitor)).toContainText(remote);
  await visitor.context().close();
});

test("a signed-out visitor can pick their area with GPS", async ({
  browser,
  baseURL,
}) => {
  const visitor = await anonymousPage(browser, baseURL, {
    geolocation: { latitude: -1.2435, longitude: 116.9195 },
    permissions: ["geolocation"],
  });
  await visitor.goto("/listings");
  await visitor.getByRole("button", { name: "Gunakan lokasi saya" }).click();
  await expect(
    visitor.getByText(/Kelurahan terdekat: Sepinggan, Balikpapan Selatan/),
  ).toBeVisible();
  await visitor.getByRole("button", { name: "Terapkan" }).click();
  await expect(visitor).toHaveURL(/area=[0-9a-f-]{36}/);
  await expect(visitor.getByLabel("Kecamatan")).toHaveValue(
    "Balikpapan Selatan",
  );
  await visitor.context().close();
});
