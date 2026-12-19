import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

const rand = () => Math.random().toString(36).slice(2, 7);

/** A datetime-local value `days` from now, as wall time in WITA (UTC+8). */
function witaInput(days: number): string {
  return new Date(Date.now() + days * 86_400_000 + 8 * 3_600_000)
    .toISOString()
    .slice(0, 16);
}

async function newClient(page: Page, testInfo: TestInfo, name: string) {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: name, client: true, worker: false },
  });
}

/** Fills the common fields of the gig form. */
async function fillGig(
  page: Page,
  g: { title: string; category: string; skill: string; mode: RegExp },
) {
  await page.goto("/dashboard/gigs/new");
  await page.getByLabel("Judul").fill(g.title);
  await page
    .getByLabel("Deskripsi")
    .fill("Pekerjaan uji dengan deskripsi yang cukup panjang untuk lolos.");
  await page.getByLabel("Kategori").selectOption({ label: g.category });
  await page.getByRole("checkbox", { name: g.skill }).check();
  await page.getByRole("radio", { name: g.mode }).check();
  await page.getByRole("radio", { name: "Harga tetap", exact: true }).check();
  await page.getByLabel("Harga (Rp)").fill("150.000");
  await page.getByRole("radio", { name: "Paling lambat" }).check();
  await page.locator("#deadlineAt").fill(witaInput(3));
}

test("a client saves a remote gig as a draft, then opens it", async ({
  page,
}, testInfo) => {
  await newClient(page, testInfo, `Klien ${rand()}`);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Kebutuhan saya" }).click();
  await expect(page.getByText("Anda belum membuat kebutuhan.")).toBeVisible();

  const title = `Foto produk ${rand()}`;
  await fillGig(page, {
    title,
    category: "Digital & kreatif",
    skill: "Fotografi",
    mode: /^Jarak jauh/,
  });
  await page.getByRole("button", { name: "Simpan sebagai draf" }).click();
  await expect(page).toHaveURL(/\/dashboard\/gigs\/[0-9a-f-]{36}\?done=saved$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Draf", { exact: true })).toBeVisible();
  await expect(page.getByText(/WITA/)).toBeVisible();

  await page.getByRole("button", { name: "Buka kebutuhan" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Kebutuhan dibuka." }),
  ).toBeVisible();
  await expect(page.getByText("Dibuka", { exact: true })).toBeVisible();

  await page.goto("/dashboard/gigs");
  const list = page.getByRole("list", { name: "Kebutuhan saya" });
  await expect(list).toContainText(title);
  await expect(list).toContainText("Dibuka");
});

test("an in-person gig needs a location; the address stays with the owner", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.slow(); // two accounts
  await newClient(page, testInfo, `Klien ${rand()}`);
  const title = `Perbaiki keran ${rand()}`;
  await fillGig(page, {
    title,
    category: "Rumah & perbaikan",
    skill: "Perbaikan pipa ringan",
    mode: /^Di lokasi/,
  });
  await page.getByRole("button", { name: "Simpan dan buka" }).click();
  // Saved as a draft, then refused for lack of a location.
  await expect(page).toHaveURL(/\/edit\?error=PHYSICAL_REQUIRES_LOCATION$/);
  // (Next.js's route announcer is also an "alert"; look inside the form.)
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Pekerjaan di lokasi membutuhkan kelurahan dan jarak pencarian.",
  );

  await page.getByLabel("Kecamatan").selectOption("Balikpapan Selatan");
  await page.getByLabel("Kelurahan").selectOption({ label: "Sepinggan" });
  await page
    .getByLabel("Cari pekerja dalam jarak")
    .selectOption({ label: "5 km" });
  await page.getByLabel(/Alamat lengkap/).fill("Jl. Uji No. 7, RT 03");
  await page.getByRole("button", { name: "Simpan dan buka" }).click();
  await expect(page).toHaveURL(
    /\/dashboard\/gigs\/[0-9a-f-]{36}\?done=published$/,
  );
  await expect(page.getByText("Sepinggan, Balikpapan Selatan")).toBeVisible();
  await expect(page.getByText("Jl. Uji No. 7, RT 03")).toBeVisible();
  const gigUrl = new URL(page.url()).pathname;

  // Nobody else can open it.
  const otherContext = await browser.newContext({ baseURL });
  const other = await otherContext.newPage();
  await newClient(other, testInfo, `Lain ${rand()}`);
  await other.goto(gigUrl);
  await expect(
    other.getByRole("heading", { name: "Halaman tidak ditemukan" }),
  ).toBeVisible();
  await expect(other.getByText("Jl. Uji No. 7, RT 03")).toHaveCount(0);
  await otherContext.close();

  // The owner cancels it with a reason.
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Alasan (opsional)").selectOption("found_someone");
  await page.getByRole("button", { name: "Batalkan kebutuhan" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Kebutuhan dibatalkan." }),
  ).toBeVisible();
  await expect(page.getByText("Dibatalkan", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Dibatalkan: Sudah menemukan orang lain"),
  ).toBeVisible();
});

test("workers without a client profile cannot create gigs", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: {
      displayName: `Pekerja ${rand()}`,
      client: false,
      worker: true,
    },
  });
  await expect(page.getByRole("link", { name: "Kebutuhan saya" })).toHaveCount(
    0,
  );
  await page.goto("/dashboard/gigs");
  await expect(
    page.getByText(/Aktifkan "Saya ingin mencari bantuan"/),
  ).toBeVisible();
});
