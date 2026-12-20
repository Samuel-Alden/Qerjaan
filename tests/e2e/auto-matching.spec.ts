import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { newWorker } from "./helpers/listings";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

const rand = () => Math.random().toString(36).slice(2, 7);

/** A datetime-local value `days` from now, as wall time in WITA (UTC+8). */
function witaInput(days: number): string {
  return new Date(Date.now() + days * 86_400_000 + 8 * 3_600_000)
    .toISOString()
    .slice(0, 16);
}

/** A unique skill keeps local leftover workers out of this test's pool. */
async function photographer(page: Page, testInfo: TestInfo, name: string) {
  await newWorker(page, testInfo, name);
  await page.goto("/dashboard");
  await page
    .getByRole("searchbox", { name: "Cari keahlian" })
    .fill("edit video");
  await page
    .getByRole("button", { name: "Tambah Videografi & edit video" })
    .click();
  await page.getByRole("button", { name: "Simpan keahlian" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Keahlian Anda telah disimpan." }),
  ).toBeVisible();
}

test("automatic matching invites one at a time, moves on after a decline, and can be stopped", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.slow();
  test.setTimeout(test.info().timeout * 3);

  const names = [`Video A ${rand()}`, `Video B ${rand()}`];
  const contexts = await Promise.all(
    names.map(() => browser.newContext({ baseURL })),
  );
  const workers = await Promise.all(contexts.map((c) => c.newPage()));
  for (let i = 0; i < 2; i++)
    await photographer(workers[i], testInfo, names[i]);

  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: `Klien ${rand()}`, client: true, worker: false },
  });
  const title = `Video promosi ${rand()}`;
  await page.goto("/dashboard/gigs/new");
  await page.getByLabel("Judul").fill(title);
  await page
    .getByLabel("Deskripsi")
    .fill("Membuat video promosi tiga puluh detik untuk produk baru kami.");
  await page
    .getByLabel("Kategori")
    .selectOption({ label: "Digital & kreatif" });
  await page.getByRole("checkbox", { name: "Videografi & edit video" }).check();
  await page.getByRole("radio", { name: /^Jarak jauh/ }).check();
  await page.getByRole("radio", { name: "Harga tetap", exact: true }).check();
  await page.getByLabel("Harga (Rp)").fill("500.000");
  await page.getByRole("radio", { name: "Paling lambat" }).check();
  await page.locator("#deadlineAt").fill(witaInput(6));
  await page.getByRole("button", { name: "Simpan dan buka" }).click();
  await expect(page).toHaveURL(/\?done=published$/);
  const gigUrl = new URL(page.url()).pathname;

  await page.getByRole("button", { name: "Mulai cari otomatis" }).click();
  await expect(page.getByText("Pencarian otomatis dimulai.")).toBeVisible();
  const status = page.getByTestId("auto-match-status");
  await expect(status).toContainText("Sedang mencari");
  await expect(status).toContainText("Percobaan 1 dari 5");
  const firstLine = await status.textContent();
  const firstIndex = names.findIndex((n) => firstLine?.includes(n));
  expect(firstIndex).toBeGreaterThanOrEqual(0);
  const second = names[1 - firstIndex];

  // Manual invitations are paused meanwhile (OQ-4).
  await page.getByRole("link", { name: "Cari pekerja" }).click();
  await expect(
    page.getByText("Pencarian otomatis sedang berjalan."),
  ).toBeVisible();

  // The invited worker declines: the run invites the other one.
  const first = workers[firstIndex];
  await first.goto("/dashboard/invitations");
  await first.getByRole("link", { name: title }).click();
  await first.getByRole("button", { name: "Tolak" }).click();
  await expect(first.getByText("Undangan ditolak.")).toBeVisible();

  await page.goto(gigUrl);
  await expect(page.getByTestId("auto-match-status")).toContainText(second);
  await expect(page.getByTestId("auto-match-status")).toContainText(
    "Percobaan 2 dari 5",
  );

  // Stopping withdraws the pending invitation (OQ-5).
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Hentikan" }).click();
  await expect(page.getByText("Pencarian otomatis dihentikan.")).toBeVisible();
  await expect(page.getByTestId("auto-match-status")).toContainText(
    "Dihentikan",
  );
  const other = workers[1 - firstIndex];
  await other.goto("/dashboard/invitations");
  await expect(
    other.getByRole("list", { name: "Undangan untuk saya" }),
  ).toContainText("Ditarik");
  // Leave the shared skill pool as we found it (the next project run reuses it).
  for (const w of workers) {
    await w.goto("/dashboard");
    await w
      .getByRole("button", { name: "Hapus Videografi & edit video" })
      .click();
    await w.getByRole("button", { name: "Simpan keahlian" }).click();
    await expect(
      w
        .getByRole("status")
        .filter({ hasText: "Keahlian Anda telah disimpan." }),
    ).toBeVisible();
  }
  await Promise.all(contexts.map((c) => c.close()));
});
