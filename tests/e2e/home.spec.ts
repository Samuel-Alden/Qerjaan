import { expect, test } from "@playwright/test";

test("home page renders the app shell in Bahasa Indonesia", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("lang", "id");
  await expect(page).toHaveTitle("Qerjaan");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Bantuan untuk pekerjaan sekali jalan, dekat dengan Anda",
    }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Qerjaan" })).toBeVisible();
  await expect(page.getByText("Wilayah uji coba: Balikpapan")).toBeVisible();
});

test("skip link moves keyboard focus to the main content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");

  const skipLink = page.getByRole("link", { name: "Langsung ke konten utama" });
  await expect(skipLink).toBeFocused();
  await skipLink.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});
