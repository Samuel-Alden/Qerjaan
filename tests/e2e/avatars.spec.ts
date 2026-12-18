import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { confirmEmail, signUp, uniqueEmail } from "./helpers/users";

/** A JPEG that carries EXIF metadata with a GPS position, like a phone photo. */
async function phonePhoto(color: string): Promise<Buffer> {
  return sharp({
    create: { width: 900, height: 700, channels: 3, background: color },
  })
    .jpeg()
    .withExif({
      IFD0: { Make: "TestPhone" },
      IFD3: { GPSLatitudeRef: "S", GPSLatitude: "1/1 15/1 0/1" },
    })
    .toBuffer();
}

test("a user can upload, replace and remove an avatar without leaking photo metadata", async ({
  page,
  request,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email, {
    onboardAs: { displayName: "Rina Avatar" },
  });

  const alt = "Foto profil Rina Avatar";
  // No avatar yet: initials are shown.
  await expect(page.getByRole("img", { name: alt })).toHaveText("RA");

  // Something that is not an image is rejected by the server.
  await page.getByLabel("Foto profil", { exact: true }).setInputFiles({
    name: "foto.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("<html>bukan gambar</html>"),
  });
  await page.getByRole("button", { name: "Unggah" }).click();
  await expect(
    page.getByText("Gambar tidak dapat dibaca. Coba gambar lain."),
  ).toBeVisible();

  // Upload a phone photo.
  await page.getByLabel("Foto profil", { exact: true }).setInputFiles({
    name: "foto.jpg",
    mimeType: "image/jpeg",
    buffer: await phonePhoto("#cc3366"),
  });
  await page.getByRole("button", { name: "Unggah" }).click();
  await expect(page.locator("form").getByRole("status")).toHaveText(
    "Foto profil Anda telah diperbarui.",
  );

  // The public profile shows it, and the published file has no metadata.
  await page.getByRole("link", { name: "Lihat profil publik" }).click();
  await expect(page).toHaveURL(/\/profiles\/[0-9a-f-]{36}$/);
  const profileUrl = page.url();
  const firstSrc = await page
    .getByRole("article")
    .getByRole("img", { name: alt })
    .getAttribute("src");
  expect(firstSrc).toMatch(/\/storage\/v1\/object\/public\/avatars\/.+\.webp$/);
  const published = await request.get(firstSrc!);
  expect(published.ok()).toBe(true);
  const body = await published.body();
  const meta = await sharp(body).metadata();
  expect(meta.format).toBe("webp");
  expect(meta.width).toBe(512);
  expect(meta.exif).toBeUndefined();
  expect(body.includes(Buffer.from("TestPhone"))).toBe(false);

  // Replacing it publishes a new file and deletes the old one.
  await page.goto("/dashboard");
  await page.getByLabel("Foto profil", { exact: true }).setInputFiles({
    name: "foto2.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 300, height: 300, channels: 3, background: "#33cc66" },
    })
      .png()
      .toBuffer(),
  });
  await page.getByRole("button", { name: "Unggah" }).click();
  await expect(page.locator("form").getByRole("status")).toHaveText(
    "Foto profil Anda telah diperbarui.",
  );
  await page.goto(profileUrl);
  const secondSrc = await page
    .getByRole("article")
    .getByRole("img", { name: alt })
    .getAttribute("src");
  expect(secondSrc).not.toBe(firstSrc);
  expect((await request.get(firstSrc!)).ok()).toBe(false);

  // Removing it brings the initials back and deletes the file.
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Hapus foto" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Foto profil Anda telah dihapus." }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Hapus foto" })).toHaveCount(0);
  await page.goto(profileUrl);
  await expect(
    page.getByRole("article").getByRole("img", { name: alt }),
  ).toHaveText("RA");
  expect((await request.get(secondSrc!)).ok()).toBe(false);
});
