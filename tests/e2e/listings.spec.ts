import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

async function newWorker(page: Page, testInfo: TestInfo, name: string) {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: name, client: false, worker: true },
  });
}

async function fillListing(
  page: Page,
  l: {
    title: string;
    category: string;
    skill: string;
    mode: RegExp;
    priceType: string;
    price?: string;
  },
) {
  await page.getByLabel("Judul").fill(l.title);
  await page
    .getByLabel("Deskripsi")
    .fill(
      "Foto produk untuk toko online, termasuk edit dasar dan latar putih.",
    );
  await page.getByLabel("Kategori").selectOption({ label: l.category });
  await page.getByRole("checkbox", { name: l.skill }).check();
  await page.getByRole("radio", { name: l.mode }).check();
  await page.getByRole("radio", { name: l.priceType, exact: true }).check();
  if (l.price !== undefined) await page.getByLabel("Harga (Rp)").fill(l.price);
}

const card = (page: Page, title: string) =>
  page
    .getByRole("list", { name: "Layanan saya" })
    .getByRole("listitem")
    .filter({ hasText: title });

test("a worker creates, publishes, pauses, duplicates and archives a listing", async ({
  page,
}, testInfo) => {
  await newWorker(page, testInfo, "Lina Foto");
  await page.getByRole("link", { name: "Layanan saya" }).click();
  await page.getByRole("link", { name: "Buat layanan baru" }).click();

  await fillListing(page, {
    title: "Foto produk UMKM",
    category: "Digital & kreatif",
    skill: "Fotografi",
    mode: /^Jarak jauh/,
    priceType: "Harga tetap",
    price: "150.000",
  });
  await page
    .getByLabel("Perkiraan waktu pengerjaan (opsional)")
    .fill("1–2 hari");
  await page.getByRole("button", { name: "Simpan draf" }).click();

  await expect(page).toHaveURL(/\/dashboard\/listings\?done=saved$/);
  await expect(
    page.getByRole("status").filter({ hasText: "Layanan disimpan." }),
  ).toBeVisible();
  const item = card(page, "Foto produk UMKM");
  await expect(item).toContainText("Draf");
  await expect(item).toContainText(/Rp\s150\.000/);

  // Publish: it appears on the public profile and its own page.
  await item.getByRole("button", { name: "Terbitkan" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Layanan diterbitkan." }),
  ).toBeVisible();
  await expect(item).toContainText("Aktif");
  await item.getByRole("link", { name: "Lihat" }).click();
  await expect(
    page.getByRole("heading", { name: "Foto produk UMKM" }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toContainText(
    "Waktu pengerjaan: 1–2 hari",
  );
  await page.getByRole("link", { name: /oleh Lina Foto/ }).click();
  await expect(page).toHaveURL(/\/profiles\/[0-9a-f-]{36}$/);
  const profileUrl = page.url();
  await expect(
    page.getByRole("link", { name: "Foto produk UMKM" }),
  ).toBeVisible();

  // Pause hides it publicly.
  await page.goto("/dashboard/listings");
  await card(page, "Foto produk UMKM")
    .getByRole("button", { name: "Jeda" })
    .click();
  await expect(card(page, "Foto produk UMKM")).toContainText("Dijeda");
  await page.goto(profileUrl);
  await expect(
    page.getByRole("link", { name: "Foto produk UMKM" }),
  ).toHaveCount(0);

  // Duplicate opens a new draft with the same content.
  await page.goto("/dashboard/listings");
  await card(page, "Foto produk UMKM")
    .getByRole("button", { name: "Duplikasi" })
    .click();
  await expect(page).toHaveURL(/\/dashboard\/listings\/[0-9a-f-]{36}\/edit$/);
  await expect(page.getByLabel("Judul")).toHaveValue("Foto produk UMKM");
  await page.goto("/dashboard/listings");
  await expect(card(page, "Foto produk UMKM")).toHaveCount(2);

  // Archive is final: no edit or publish actions remain.
  const paused = card(page, "Foto produk UMKM").filter({ hasText: "Dijeda" });
  page.once("dialog", (d) => d.accept());
  await paused.getByRole("button", { name: "Arsipkan" }).click();
  const archived = card(page, "Foto produk UMKM").filter({
    hasText: "Diarsipkan",
  });
  await expect(archived).toBeVisible();
  await expect(archived.getByRole("link", { name: "Ubah" })).toHaveCount(0);
  await expect(
    archived.getByRole("button", { name: /Terbitkan|Aktifkan lagi/ }),
  ).toHaveCount(0);
});

test("prices are validated on the server and quotes have no price", async ({
  page,
}, testInfo) => {
  await newWorker(page, testInfo, "Rudi Harga");
  await page.goto("/dashboard/listings/new");
  await fillListing(page, {
    title: "Desain logo usaha",
    category: "Digital & kreatif",
    skill: "Desain grafis",
    mode: /^Jarak jauh/,
    priceType: "Harga tetap",
    price: "999",
  });
  await page.getByRole("button", { name: "Simpan draf" }).click();
  await expect(
    page.getByText("Masukkan harga Rp1.000 sampai Rp100.000.000."),
  ).toBeVisible();

  await page
    .getByRole("radio", { name: "Sesuai permintaan", exact: true })
    .check();
  await expect(page.getByLabel("Harga (Rp)")).toHaveCount(0);
  await page.getByRole("button", { name: "Simpan draf" }).click();
  await expect(card(page, "Desain logo usaha")).toContainText(
    "Harga sesuai permintaan",
  );
});

test("an in-person listing cannot be published without a service area", async ({
  page,
}, testInfo) => {
  await newWorker(page, testInfo, "Tono Tukang");
  await page.goto("/dashboard/listings/new");
  await fillListing(page, {
    title: "Perbaikan keran bocor",
    category: "Rumah & perbaikan",
    skill: "Perbaikan pipa ringan",
    mode: /^Di lokasi(?! atau)/,
    priceType: "Mulai dari",
    price: "100000",
  });
  await page.getByRole("button", { name: "Simpan dan terbitkan" }).click();

  // Saved as a draft, but not published: the edit page explains why.
  await expect(page).toHaveURL(/\/edit\?error=PHYSICAL_REQUIRES_AREA$/);
  await expect(page.getByText(/memerlukan area layanan/)).toBeVisible();
  await page.goto("/dashboard/listings");
  await expect(card(page, "Perbaikan keran bocor")).toContainText("Draf");
});
