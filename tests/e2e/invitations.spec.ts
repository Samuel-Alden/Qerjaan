import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { newWorker, publishListing, setServiceArea } from "./helpers/listings";
import { findCandidate } from "./helpers/matching";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

const rand = () => Math.random().toString(36).slice(2, 7);
const ADDRESS = "Jl. Undangan No. 9, RT 01";

/** A datetime-local value `days` from now, as wall time in WITA (UTC+8). */
function witaInput(days: number): string {
  return new Date(Date.now() + days * 86_400_000 + 8 * 3_600_000)
    .toISOString()
    .slice(0, 16);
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

async function newPlumber(page: Page, testInfo: TestInfo, name: string) {
  await newWorker(page, testInfo, name);
  await addPlumbingSkill(page);
  await setServiceArea(page, {
    district: "Balikpapan Selatan",
    name: "Sepinggan",
    km: 10,
  });
}

/** Fills schedule and place of an in-person gig, then opens it. */
async function finishAndOpen(page: Page) {
  await page.getByRole("radio", { name: "Paling lambat" }).check();
  await page.locator("#deadlineAt").fill(witaInput(3));
  await page.getByLabel("Kecamatan").selectOption("Balikpapan Selatan");
  await page.getByLabel("Kelurahan").selectOption({ label: "Sepinggan" });
  await page
    .getByLabel("Cari pekerja dalam jarak")
    .selectOption({ label: "10 km" });
  await page.getByLabel(/Alamat lengkap/).fill(ADDRESS);
  await page.getByRole("button", { name: "Simpan dan buka" }).click();
}

test("a client invites from the results; the worker accepts and only then sees the address", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.slow();
  test.setTimeout(test.info().timeout * 2);

  const workerName = `Tukang ${rand()}`;
  const workerContext = await browser.newContext({ baseURL });
  const worker = await workerContext.newPage();
  await newPlumber(worker, testInfo, workerName);

  // The client opens an in-person gig and invites from "Cari pekerja".
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: `Klien ${rand()}`, client: true, worker: false },
  });
  const title = `Perbaiki keran ${rand()}`;
  await page.goto("/dashboard/gigs/new");
  await page.getByLabel("Judul").fill(title);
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
  await finishAndOpen(page);
  await expect(page).toHaveURL(/\?done=published$/);
  const gigUrl = new URL(page.url()).pathname;

  await page.getByRole("link", { name: "Cari pekerja" }).click();
  const card = await findCandidate(page, workerName);
  await card.getByText("Undang", { exact: true }).click();
  await card
    .getByLabel("Catatan untuk pekerja (opsional)")
    .fill("Bisa datang besok pagi?");
  await card.getByLabel("Usulan harga (Rp, opsional)").fill("140.000");
  await card.getByRole("button", { name: "Kirim undangan" }).click();
  // The page refreshes and the card now says the worker is invited.
  await expect(card.getByText("Sudah diundang")).toBeVisible();

  // The worker sees the invitation, without the address.
  await worker.goto("/dashboard");
  await worker.getByRole("link", { name: "Undangan untuk saya" }).click();
  await worker.getByRole("link", { name: title }).click();
  await expect(worker.getByText("Bisa datang besok pagi?")).toBeVisible();
  await expect(worker.getByText(/Usulan harga: Rp\s?140\.000/)).toBeVisible();
  await expect(worker.getByText("Sekitar ≤ 5 km")).toBeVisible();
  await expect(worker.getByText(ADDRESS)).toHaveCount(0);
  await expect(
    worker.getByText(
      "Alamat lengkap ditampilkan setelah Anda menerima undangan.",
    ),
  ).toBeVisible();

  await worker.getByRole("button", { name: "Terima" }).click();
  await expect(
    worker.getByRole("status").filter({
      hasText: "Undangan diterima. Alamat lengkap kini ditampilkan.",
    }),
  ).toBeVisible();
  await worker.reload();
  await expect(worker.getByText(new RegExp(ADDRESS))).toBeVisible();
  await expect(worker.getByText("Diterima", { exact: true })).toBeVisible();
  await workerContext.close();

  // The client sees the acceptance.
  await page.goto(gigUrl);
  const row = page
    .getByTestId("gig-invitation")
    .filter({ hasText: workerName });
  await expect(row).toContainText("Diterima");
});

test("inviting with a listing opens a prefilled gig and invites; a decline shows its reason", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.slow();
  test.setTimeout(test.info().timeout * 2);

  const workerName = `Layanan ${rand()}`;
  const listingTitle = `Servis pipa ${rand()}`;
  const workerContext = await browser.newContext({ baseURL });
  const worker = await workerContext.newPage();
  await newPlumber(worker, testInfo, workerName);
  await publishListing(worker, {
    title: listingTitle,
    category: "Rumah & perbaikan",
    skill: "Perbaikan pipa ringan",
    mode: /^Di lokasi(?! atau)/,
    price: "120000",
  });

  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: `Klien ${rand()}`, client: true, worker: false },
  });
  await page.goto("/listings");
  await page.getByRole("link", { name: listingTitle }).first().click();
  await page.getByRole("link", { name: "Undang dengan layanan ini" }).click();
  await expect(page).toHaveURL(/\/dashboard\/gigs\/new\?fromListing=/);
  // Next.js keeps the listings page mounted (hidden) after client navigation;
  // load the form on its own so field labels are unique.
  await page.reload();
  await expect(page.getByText(`${workerName} otomatis diundang`)).toBeVisible();
  await expect(page.getByLabel("Judul")).toHaveValue(listingTitle);
  await expect(
    page.getByRole("checkbox", { name: "Perbaikan pipa ringan" }),
  ).toBeChecked();
  await expect(page.getByLabel("Harga (Rp)")).toHaveValue("120000");
  await page
    .getByLabel("Deskripsi")
    .fill("Pekerjaan uji dari layanan, dengan deskripsi yang cukup panjang.");
  await finishAndOpen(page);
  await expect(page).toHaveURL(/\?done=publishedInvited$/);
  await expect(
    page.getByText("Kebutuhan dibuka dan pekerja telah diundang."),
  ).toBeVisible();
  const row = page
    .getByTestId("gig-invitation")
    .filter({ hasText: workerName });
  await expect(row).toContainText("Menunggu jawaban");

  // The worker declines with a reason; the client sees it.
  await worker.goto("/dashboard/invitations");
  await worker.getByRole("link", { name: listingTitle }).click();
  await worker
    .getByLabel("Alasan menolak (opsional)")
    .selectOption({ label: "Terlalu jauh" });
  await worker.getByRole("button", { name: "Tolak" }).click();
  await expect(
    worker.getByRole("status").filter({ hasText: "Undangan ditolak." }),
  ).toBeVisible();
  await workerContext.close();

  await page.reload();
  await expect(row).toContainText("Ditolak: Terlalu jauh");
});
