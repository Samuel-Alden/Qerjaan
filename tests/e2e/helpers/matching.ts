import { expect, type Locator, type Page } from "@playwright/test";

/**
 * The candidate card for `name` in "Cari pekerja", paging through the
 * browser-side pages (the local database may hold many test workers).
 */
export async function findCandidate(
  page: Page,
  name: string,
): Promise<Locator> {
  await expect(
    page.getByRole("heading", { name: "Pekerja yang cocok" }),
  ).toBeVisible();
  for (let i = 0; i < 5; i++) {
    const card = page.getByTestId("candidate").filter({ hasText: name });
    if (await card.count()) return card;
    const next = page.getByRole("button", { name: "Berikutnya" });
    if (!(await next.isVisible()) || (await next.isDisabled())) break;
    await next.click();
  }
  return page.getByTestId("candidate").filter({ hasText: name });
}
