import { expect, test, type Page } from "@playwright/test";
import { newWorker, publishListing } from "./helpers/listings";

const rand = () => Math.random().toString(36).slice(2, 7);

/** A worker with one published remote listing; returns their public URLs. */
async function seedWorker(
  page: Page,
  testInfo: Parameters<typeof newWorker>[1],
  name: string,
) {
  await newWorker(page, testInfo, name);
  const listing = `Desain blok ${rand()}`;
  await publishListing(page, {
    title: listing,
    category: "Digital & kreatif",
    skill: "Desain grafis",
    mode: /^Jarak jauh/,
    price: "250000",
  });
  const listingUrl = await page
    .getByRole("link", { name: "Lihat", exact: true })
    .first()
    .getAttribute("href");
  await page.goto("/dashboard");
  const profileUrl = await page
    .getByRole("link", { name: "Lihat profil publik" })
    .getAttribute("href");
  expect(profileUrl).toMatch(/^\/profiles\/[0-9a-f-]{36}$/);
  expect(listingUrl).toMatch(/^\/listings\/[0-9a-f-]{36}$/);
  return { profileUrl: profileUrl!, listingUrl: listingUrl!, listing };
}

const notFound = (page: Page) =>
  expect(
    page.getByRole("heading", { name: "Halaman tidak ditemukan" }),
  ).toBeVisible();

test("a block hides both people from each other until it is lifted", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.slow(); // two sign-ups, two listings, three browsers
  const tag = rand();
  const anaName = `Ana ${tag}`;
  const budiName = `Budi ${tag}`;

  const ana = await seedWorker(page, testInfo, anaName);
  const budiContext = await browser.newContext({ baseURL });
  const budiPage = await budiContext.newPage();
  const budi = await seedWorker(budiPage, testInfo, budiName);

  // Ana blocks Budi from his profile, after confirming.
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto(budi.profileUrl);
  await page.getByRole("button", { name: "Blokir" }).click();
  await expect(page).toHaveURL(/\/dashboard\/blocks\?done=blocked$/);
  await expect(page.getByRole("status")).toHaveText("Pengguna telah diblokir.");
  const list = page.getByRole("list", { name: "Pengguna yang diblokir" });
  await expect(list).toContainText(budiName);

  // Budi and his listing are gone for Ana.
  await page.goto(budi.profileUrl);
  await notFound(page);
  await page.goto(budi.listingUrl);
  await notFound(page);
  await page.goto("/listings");
  await expect(page.getByText(budi.listing)).toHaveCount(0);

  // Ana is gone for Budi too, and Budi is never told.
  await budiPage.goto(ana.profileUrl);
  await notFound(budiPage);
  await budiPage.goto(ana.listingUrl);
  await notFound(budiPage);
  await budiPage.goto("/dashboard/blocks");
  await expect(
    budiPage.getByText("Anda belum memblokir siapa pun."),
  ).toBeVisible();

  // Signed-out visitors still see both.
  const anonContext = await browser.newContext({ baseURL });
  const anon = await anonContext.newPage();
  await anon.goto(ana.profileUrl);
  await expect(anon.getByRole("heading", { name: anaName })).toBeVisible();
  await anon.goto(budi.profileUrl);
  await expect(anon.getByRole("heading", { name: budiName })).toBeVisible();
  await expect(anon.getByRole("button", { name: "Blokir" })).toHaveCount(0);
  await anonContext.close();

  // Ana unblocks Budi from the list; both see each other again.
  await page.goto("/dashboard/blocks");
  await page.getByRole("button", { name: `Buka blokir: ${budiName}` }).click();
  await expect(page).toHaveURL(/\/dashboard\/blocks\?done=unblocked$/);
  await expect(page.getByRole("status")).toHaveText("Blokir telah dibuka.");
  await expect(page.getByText("Anda belum memblokir siapa pun.")).toBeVisible();
  await page.goto(budi.profileUrl);
  await expect(page.getByRole("heading", { name: budiName })).toBeVisible();
  await budiPage.goto(ana.profileUrl);
  await expect(budiPage.getByRole("heading", { name: anaName })).toBeVisible();
  await budiContext.close();
});

test("nobody sees a block button on their own profile", async ({
  page,
}, testInfo) => {
  const name = `Sendiri ${rand()}`;
  await newWorker(page, testInfo, name);
  await page.getByRole("link", { name: "Lihat profil publik" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("button", { name: "Blokir" })).toHaveCount(0);
});
