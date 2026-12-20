import { expect, test } from "@playwright/test";
import { newWorker, publishListing } from "./helpers/listings";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

const rand = () => Math.random().toString(36).slice(2, 7);

test("a signed-in user reports a listing and sees it under Laporan saya", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.slow();

  const title = `Desain logo ${rand()}`;
  const workerContext = await browser.newContext({ baseURL });
  const worker = await workerContext.newPage();
  await newWorker(worker, testInfo, `Desainer ${rand()}`);
  await publishListing(worker, {
    title,
    category: "Digital & kreatif",
    skill: "Desain grafis",
    mode: /^Jarak jauh/,
    price: "250000",
  });
  const listingUrl = await (async () => {
    await worker.goto("/listings");
    return worker
      .getByRole("link", { name: title })
      .first()
      .getAttribute("href");
  })();
  await workerContext.close();
  expect(listingUrl).toBeTruthy();

  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: {
      displayName: `Pelapor ${rand()}`,
      client: true,
      worker: false,
    },
  });
  await page.goto(listingUrl!);
  const report = page.getByTestId("report-listing");
  await report.getByText("Laporkan", { exact: true }).click();
  await report.getByLabel("Alasan").selectOption({ label: "Penipuan" });
  await report
    .getByLabel("Keterangan (opsional)")
    .fill("Meminta transfer di muka ke rekening pribadi.");
  await report.getByRole("button", { name: "Kirim laporan" }).click();
  await expect(
    page.getByText(
      "Laporan terkirim. Terima kasih, moderator akan meninjaunya.",
    ),
  ).toBeVisible();

  await page.goto("/dashboard/reports");
  const list = page.getByRole("list", { name: "Laporan saya" });
  await expect(list).toContainText("layanan ini · Penipuan");
  await expect(list).toContainText("Menunggu");
});
