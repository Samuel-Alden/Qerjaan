import { expect, test } from "@playwright/test";
import { newWorker } from "./helpers/listings";
import { findCandidate } from "./helpers/matching";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

const rand = () => Math.random().toString(36).slice(2, 7);

/** A datetime-local value `days` from now, as wall time in WITA (UTC+8). */
function witaInput(days: number): string {
  return new Date(Date.now() + days * 86_400_000 + 8 * 3_600_000)
    .toISOString()
    .slice(0, 16);
}

test("the worker's bell updates live on an invitation and leads to it", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.slow();
  test.setTimeout(test.info().timeout * 2);

  const workerName = `Fotografer ${rand()}`;
  const workerContext = await browser.newContext({ baseURL });
  const worker = await workerContext.newPage();
  await newWorker(worker, testInfo, workerName);
  await worker.goto("/dashboard");
  await worker
    .getByRole("searchbox", { name: "Cari keahlian" })
    .fill("fotografi");
  await worker.getByRole("button", { name: "Tambah Fotografi" }).click();
  await worker.getByRole("button", { name: "Simpan keahlian" }).click();
  await expect(
    worker
      .getByRole("status")
      .filter({ hasText: "Keahlian Anda telah disimpan." }),
  ).toBeVisible();
  const bell = worker.getByTestId("notification-bell");
  await expect(bell).toHaveAccessibleName("Notifikasi");

  const clientName = `Klien ${rand()}`;
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: clientName, client: true, worker: false },
  });
  const title = `Foto menu ${rand()}`;
  await page.goto("/dashboard/gigs/new");
  await page.getByLabel("Judul").fill(title);
  await page
    .getByLabel("Deskripsi")
    .fill("Memotret menu restoran untuk aplikasi pesan antar kami.");
  await page
    .getByLabel("Kategori")
    .selectOption({ label: "Digital & kreatif" });
  await page.getByRole("checkbox", { name: "Fotografi" }).check();
  await page.getByRole("radio", { name: /^Jarak jauh/ }).check();
  await page.getByRole("radio", { name: "Harga tetap", exact: true }).check();
  await page.getByLabel("Harga (Rp)").fill("150.000");
  await page.getByRole("radio", { name: "Paling lambat" }).check();
  await page.locator("#deadlineAt").fill(witaInput(4));
  await page.getByRole("button", { name: "Simpan dan buka" }).click();
  await expect(page).toHaveURL(/\?done=published$/);
  await page.getByRole("link", { name: "Cari pekerja" }).click();
  const card = await findCandidate(page, workerName);
  await card.getByText("Undang", { exact: true }).click();
  await card.getByRole("button", { name: "Kirim undangan" }).click();
  await expect(card.getByText("Sudah diundang")).toBeVisible();

  // Live: the worker's open page shows the unread count without reloading.
  await expect(bell).toHaveAccessibleName("Notifikasi, 1 belum dibaca", {
    timeout: 15_000,
  });

  await bell.click();
  await expect(page.getByRole("heading", { name: "Notifikasi" })).toHaveCount(
    0,
  );
  const item = worker
    .getByRole("list", { name: "Notifikasi" })
    .getByRole("link")
    .filter({ hasText: title });
  await expect(item).toContainText(`${clientName} mengundang Anda`);
  await worker
    .getByRole("button", { name: "Tandai semua sudah dibaca" })
    .click();
  await expect(
    worker.getByRole("button", { name: "Tandai semua sudah dibaca" }),
  ).toHaveCount(0);
  await worker.reload();
  await expect(worker.getByTestId("notification-bell")).toHaveAccessibleName(
    "Notifikasi",
  );

  await worker
    .getByRole("list", { name: "Notifikasi" })
    .getByRole("link")
    .filter({ hasText: title })
    .click();
  await expect(worker.getByRole("heading", { name: title })).toBeVisible();
  await expect(worker.getByRole("button", { name: "Terima" })).toBeVisible();
  await workerContext.close();
});
