import { expect, type Page, test } from "@playwright/test";
import { newWorker, publishListing } from "./helpers/listings";
import { grantStaffRole, totp } from "./helpers/staff";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

const rand = () => Math.random().toString(36).slice(2, 7);

/** The form on the report page whose submit button has this name. */
const actionForm = (page: Page, button: string) =>
  page.locator("form", { has: page.getByRole("button", { name: button }) });

test("a two-factor moderator hides a reported listing; owner and reporter are told", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.slow();
  const ownerName = `Pemilik ${rand()}`;
  const title = `Jasa foto ${rand()}`;

  // A worker publishes a listing.
  const ownerContext = await browser.newContext({ baseURL });
  const owner = await ownerContext.newPage();
  await newWorker(owner, testInfo, ownerName);
  await publishListing(owner, {
    title,
    category: "Digital & kreatif",
    skill: "Fotografi",
    mode: /^Jarak jauh/,
    price: "200000",
  });
  await owner.goto("/listings");
  const listingUrl = await owner
    .getByRole("link", { name: title })
    .first()
    .getAttribute("href");
  expect(listingUrl).toBeTruthy();

  // Someone reports it.
  const reporterContext = await browser.newContext({ baseURL });
  const reporter = await reporterContext.newPage();
  const reporterEmail = uniqueEmail(testInfo);
  await signUp(reporter, reporterEmail);
  await confirmEmail(reporter, reporterEmail, {
    onboardAs: { displayName: `Pelapor ${rand()}`, client: true },
  });
  await reporter.goto(listingUrl!);
  const report = reporter.getByTestId("report-listing");
  await report.getByText("Laporkan", { exact: true }).click();
  await report.getByLabel("Alasan").selectOption({ label: "Penipuan" });
  await report.getByRole("button", { name: "Kirim laporan" }).click();
  await expect(reporter.getByText(/Laporan terkirim/)).toBeVisible();

  // A moderator is granted the role, then sets up two-factor.
  const modEmail = uniqueEmail(testInfo);
  await signUp(page, modEmail);
  await confirmEmail(page, modEmail, {
    onboardAs: { displayName: `Moderator ${rand()}`, client: true },
  });
  await grantStaffRole(modEmail);
  await page.goto("/dashboard/moderation");
  await expect(
    page.getByText(
      "Alat moderasi memerlukan sesi yang sudah diverifikasi dua langkah.",
    ),
  ).toBeVisible();
  await page.goto("/dashboard/security");
  await page
    .getByRole("button", { name: "Daftarkan aplikasi autentikator" })
    .click();
  const secretText = await page.getByTestId("totp-secret").innerText();
  const secret = secretText.split(":").pop()!.trim();
  await page.getByLabel("Kode 6 angka").fill(totp(secret));
  await page.getByRole("button", { name: "Verifikasi" }).click();
  await expect(page.getByTestId("aal2")).toBeVisible();

  // The queue shows the report; the moderator hides the listing.
  await page.goto("/dashboard/moderation");
  await page
    .getByRole("link", {
      name: new RegExp(`Penipuan · layanan ini · ${ownerName}`),
    })
    .click();
  await expect(page.getByText(title).first()).toBeVisible();
  const hide = actionForm(page, "Sembunyikan konten");
  await hide
    .getByLabel("Alasan (dicatat di log audit)")
    .fill("Penipuan transfer di muka.");
  await hide.getByRole("button", { name: "Sembunyikan konten" }).click();
  // The form becomes "show again" once the listing is hidden.
  await expect(
    page.getByRole("button", { name: "Tampilkan lagi" }),
  ).toBeVisible();
  const close = actionForm(page, "Tutup: sudah ditindak");
  await close
    .getByLabel("Alasan (dicatat di log audit)")
    .fill("Disembunyikan.");
  await close.getByRole("button", { name: "Tutup: sudah ditindak" }).click();
  await expect(
    page.getByRole("button", { name: "Tutup: sudah ditindak" }),
  ).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Sudah ditinjau").first()).toBeVisible();
  await expect(page.getByText("Riwayat moderasi")).toBeVisible();

  // The listing is gone; both sides see a notice without details.
  await reporter.goto(listingUrl!);
  await expect(reporter.getByRole("heading", { name: title })).toHaveCount(0);
  await reporter.goto("/dashboard");
  await expect(
    reporter.getByText(
      "Laporan Anda tentang layanan ini sudah ditinjau. Terima kasih.",
    ),
  ).toBeVisible();
  await owner.goto("/dashboard");
  await expect(
    owner.getByText(
      "Moderator menyembunyikan layanan ini milik Anda karena melanggar kebijakan: Penipuan.",
    ),
  ).toBeVisible();

  await ownerContext.close();
  await reporterContext.close();
});
