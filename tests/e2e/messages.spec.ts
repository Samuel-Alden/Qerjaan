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

test("client and worker chat live; the chat closes with the invitation and disappears after a block", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.slow();
  test.setTimeout(test.info().timeout * 2);

  // A remote photographer (default settings: taking remote work).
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

  // The client opens a remote gig and invites them.
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: `Klien ${rand()}`, client: true, worker: false },
  });
  await page.goto("/dashboard/gigs/new");
  await page.getByLabel("Judul").fill(`Foto produk ${rand()}`);
  await page
    .getByLabel("Deskripsi")
    .fill("Pekerjaan uji dengan deskripsi yang cukup panjang untuk lolos.");
  await page
    .getByLabel("Kategori")
    .selectOption({ label: "Digital & kreatif" });
  await page.getByRole("checkbox", { name: "Fotografi" }).check();
  await page.getByRole("radio", { name: /^Jarak jauh/ }).check();
  await page.getByRole("radio", { name: "Harga tetap", exact: true }).check();
  await page.getByLabel("Harga (Rp)").fill("150.000");
  await page.getByRole("radio", { name: "Paling lambat" }).check();
  await page.locator("#deadlineAt").fill(witaInput(3));
  await page.getByRole("button", { name: "Simpan dan buka" }).click();
  await expect(page).toHaveURL(/\?done=published$/);
  const gigUrl = new URL(page.url()).pathname;

  await page.getByRole("link", { name: "Cari pekerja" }).click();
  const card = await findCandidate(page, workerName);
  await card.getByText("Undang", { exact: true }).click();
  await card.getByRole("button", { name: "Kirim undangan" }).click();
  await expect(card.getByText("Sudah diundang")).toBeVisible();

  // The client opens the chat from the gig and writes.
  await page.goto(gigUrl);
  await page
    .getByTestId("gig-invitation")
    .filter({ hasText: workerName })
    .getByRole("link", { name: "Buka percakapan" })
    .click();
  await expect(page).toHaveURL(/\/dashboard\/conversations\/[0-9a-f-]{36}$/);
  const chatUrl = new URL(page.url()).pathname;
  await expect(page.getByRole("note")).toContainText("Tetap waspada");
  await page
    .getByRole("textbox", { name: "Pesan" })
    .fill("Halo, kapan bisa mulai?");
  await page.getByRole("button", { name: "Kirim" }).click();
  const clientChat = page.getByTestId("chat-messages");
  await expect(clientChat).toContainText("Halo, kapan bisa mulai?");

  // The worker sees it as unread, opens it and replies.
  await worker.goto("/dashboard/conversations");
  const item = worker
    .getByRole("link")
    .filter({ hasText: "Halo, kapan bisa mulai?" });
  await expect(item).toContainText("Belum dibaca");
  await item.click();
  await expect(worker.getByTestId("chat-messages")).toContainText(
    "Halo, kapan bisa mulai?",
  );
  await worker
    .getByRole("textbox", { name: "Pesan" })
    .fill("Besok pagi bisa.\nWA 0812-0000-0000");

  // Live: the client sees the reply without reloading.
  await worker.getByRole("button", { name: "Kirim" }).click();
  await expect(clientChat).toContainText("Besok pagi bisa.", {
    timeout: 15_000,
  });

  // The worker declines: the chat becomes read-only for both.
  await worker.getByRole("link", { name: /^Tentang:/ }).click();
  await worker.getByRole("button", { name: "Tolak" }).click();
  await expect(
    worker.getByRole("status").filter({ hasText: "Undangan ditolak." }),
  ).toBeVisible();
  await worker.goto(chatUrl);
  await expect(worker.getByTestId("chat-messages")).toContainText(
    "Besok pagi bisa.",
  );
  await expect(worker.getByText("Percakapan ini sudah ditutup")).toBeVisible();
  await expect(worker.getByRole("textbox", { name: "Pesan" })).toHaveCount(0);

  // The client blocks the worker: the chat is gone for both.
  await page.goto("/dashboard/conversations");
  await expect(
    page.getByRole("link").filter({ hasText: workerName }),
  ).toBeVisible();
  await page.goto(gigUrl);
  await page
    .getByTestId("gig-invitation")
    .filter({ hasText: workerName })
    .getByRole("link", { name: workerName })
    .click();
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Blokir" }).click();
  await expect(page).toHaveURL(/\/dashboard\/blocks/);

  await page.goto("/dashboard/conversations");
  await expect(
    page.getByRole("link").filter({ hasText: workerName }),
  ).toHaveCount(0);
  await page.goto(chatUrl);
  await expect(
    page.getByRole("heading", { name: "Halaman tidak ditemukan" }),
  ).toBeVisible();
  await worker.goto(chatUrl);
  await expect(
    worker.getByRole("heading", { name: "Halaman tidak ditemukan" }),
  ).toBeVisible();
  await workerContext.close();
});
