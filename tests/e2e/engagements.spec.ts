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

test("worker proposes terms, client confirms the same version, and both see the engagement", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.slow();
  test.setTimeout(test.info().timeout * 2);

  const workerName = `Desainer ${rand()}`;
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

  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: `Klien ${rand()}`, client: true, worker: false },
  });
  const title = `Foto katalog ${rand()}`;
  await page.goto("/dashboard/gigs/new");
  await page.getByLabel("Judul").fill(title);
  await page
    .getByLabel("Deskripsi")
    .fill("Memotret dua puluh produk untuk katalog toko daring kami.");
  await page
    .getByLabel("Kategori")
    .selectOption({ label: "Digital & kreatif" });
  await page.getByRole("checkbox", { name: "Fotografi" }).check();
  await page.getByRole("radio", { name: /^Jarak jauh/ }).check();
  await page.getByRole("radio", { name: "Harga tetap", exact: true }).check();
  await page.getByLabel("Harga (Rp)").fill("150.000");
  await page.getByRole("radio", { name: "Paling lambat" }).check();
  await page.locator("#deadlineAt").fill(witaInput(5));
  await page.getByRole("button", { name: "Simpan dan buka" }).click();
  await expect(page).toHaveURL(/\?done=published$/);
  const gigUrl = new URL(page.url()).pathname;

  await page.getByRole("link", { name: "Cari pekerja" }).click();
  const card = await findCandidate(page, workerName);
  await card.getByText("Undang", { exact: true }).click();
  await card.getByRole("button", { name: "Kirim undangan" }).click();
  await expect(card.getByText("Sudah diundang")).toBeVisible();

  // The worker accepts and proposes terms (prefilled from the gig).
  await worker.goto("/dashboard/invitations");
  await worker.getByRole("link", { name: title }).click();
  await worker.getByRole("button", { name: "Terima" }).click();
  await worker.getByRole("link", { name: "Sepakati syarat" }).click();
  await expect(worker.getByTestId("disclaimers")).toContainText(
    "Pembayaran diatur langsung",
  );
  await expect(worker.getByLabel("Lingkup pekerjaan")).toHaveValue(
    /dua puluh produk/,
  );
  await worker.getByLabel("Harga total (Rp)").fill("140.000");
  await worker
    .getByLabel(/Kesepakatan pembayaran/)
    .fill("Transfer setelah foto dikirim");
  await worker.getByRole("button", { name: "Kirim usulan" }).click();
  await expect(
    worker.getByRole("status").filter({ hasText: "Usulan terkirim." }),
  ).toBeVisible();
  const latest = worker.getByTestId("latest-terms");
  await expect(latest).toContainText("versi 1");
  await expect(latest).toContainText(/Rp\s?140\.000/);
  await expect(latest).toContainText("Menunggu konfirmasi");
  await expect(
    worker.getByRole("button", { name: "Konfirmasi versi 1" }),
  ).toHaveCount(0);

  // The client confirms version 1: the engagement exists for both.
  await page.goto(gigUrl);
  await page
    .getByTestId("gig-invitation")
    .filter({ hasText: workerName })
    .getByRole("link", { name: "Sepakati syarat" })
    .click();
  await expect(page.getByTestId("latest-terms")).toContainText(
    "Transfer setelah foto dikirim",
  );
  await page.getByRole("button", { name: "Konfirmasi versi 1" }).click();
  await expect(page).toHaveURL(
    /\/dashboard\/engagements\/[0-9a-f-]{36}\?done=created$/,
  );
  await expect(page.getByText("Syarat disepakati kedua pihak.")).toBeVisible();
  // Next.js keeps the agreement page mounted (hidden) after the redirect.
  await page.reload();
  await expect(page.getByText("Disepakati", { exact: true })).toBeVisible();
  await expect(page.getByText(/Rp\s?140\.000/)).toBeVisible();

  await page.goto(gigUrl);
  await expect(page.getByText("Terisi", { exact: true })).toBeVisible();

  await worker.goto("/dashboard/engagements");
  await expect(
    worker.getByRole("list", { name: "Pekerjaan saya" }),
  ).toContainText(title);

  // Lifecycle (M14): start, submit, request changes, submit, confirm.
  page.on("dialog", (d) => d.accept());
  worker.on("dialog", (d) => d.accept());
  await page.goto(gigUrl);
  const engagementUrl = await page
    .getByRole("link", { name: "Lihat pekerjaan" })
    .first()
    .getAttribute("href");
  expect(engagementUrl).toBeTruthy();
  await page.goto(engagementUrl!);
  await page.getByRole("button", { name: "Tandai mulai dikerjakan" }).click();
  await expect(
    page.getByText("Status diperbarui: sedang dikerjakan."),
  ).toBeVisible();

  await worker.goto(engagementUrl!);
  await worker.getByRole("button", { name: "Tandai selesai" }).click();
  await expect(
    worker.getByText("Ditandai selesai. Menunggu konfirmasi klien."),
  ).toBeVisible();

  await page.goto(engagementUrl!);
  await page.getByRole("button", { name: "Minta perbaikan" }).click();
  await expect(
    page.getByText("Status diperbarui: sedang dikerjakan."),
  ).toBeVisible();
  await worker.goto(engagementUrl!);
  await worker.getByRole("button", { name: "Tandai selesai" }).click();
  await expect(
    worker.getByText("Ditandai selesai. Menunggu konfirmasi klien."),
  ).toBeVisible();
  await expect(
    worker.getByRole("button", { name: "Konfirmasi selesai" }),
  ).toHaveCount(0);

  await page.goto(engagementUrl!);
  await page.getByRole("button", { name: "Konfirmasi selesai" }).click();
  await expect(page.getByText("Pekerjaan selesai.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Selesai", { exact: true })).toBeVisible();
  const timeline = page.getByRole("region", { name: "Riwayat status" });
  await expect(timeline).toContainText("perbaikan diminta");
  await expect(page.getByRole("button", { name: /Batalkan/ })).toHaveCount(0);

  // Reviews (M17): the client's review stays hidden until the worker reviews.
  await page.getByLabel("5 bintang").check();
  await page.getByLabel("Ulasan (opsional)").fill("Foto rapi dan tepat waktu.");
  await page.getByRole("button", { name: "Kirim ulasan" }).click();
  await expect(page.getByText(/Ulasan Anda terkirim/)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("my-review")).toContainText("★★★★★");
  await expect(page.getByTestId("other-review")).toHaveCount(0);

  await worker.goto(engagementUrl!);
  await expect(worker.getByTestId("other-review")).toHaveCount(0);
  await worker.getByLabel("4 bintang").check();
  await worker.getByRole("button", { name: "Kirim ulasan" }).click();
  await expect(worker.getByText(/Ulasan Anda terkirim/)).toBeVisible();
  await worker.reload();
  await expect(worker.getByTestId("other-review")).toContainText(
    "Foto rapi dan tepat waktu.",
  );

  // Public: the worker's profile shows the review; one review is still "Baru".
  await worker.goto("/dashboard");
  await worker.getByRole("link", { name: "Lihat profil publik" }).click();
  await expect(worker.getByTestId("rating-worker")).toHaveText(
    "Baru · 1 ulasan",
  );
  await expect(worker.getByText("Foto rapi dan tepat waktu.")).toBeVisible();
  await workerContext.close();
});
