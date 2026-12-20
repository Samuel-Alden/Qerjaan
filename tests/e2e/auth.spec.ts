import { expect, test } from "@playwright/test";
import { confirmLinkFrom, waitForEmail } from "./helpers/mailpit";
import {
  PASSWORD,
  confirmEmail,
  openEmailLink,
  signIn,
  signOut,
  signUp,
  uniqueEmail,
} from "./helpers/users";

test("sign up, confirm by email, sign out and sign back in", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);

  await signUp(page, email);
  await expect(
    page.getByRole("heading", { name: "Cek email Anda" }),
  ).toBeVisible();

  await confirmEmail(page, email);
  await expect(page.getByText(`Masuk sebagai ${email}`)).toBeVisible();

  await signOut(page);
  await expect(page.getByRole("link", { name: "Masuk" })).toBeVisible();

  await signIn(page, email);
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("an unconfirmed account cannot sign in", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);

  await signIn(page, email);
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "belum dikonfirmasi",
  );
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("wrong password shows a generic error", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email);
  await signOut(page);

  await signIn(page, email, "salah12345");
  await expect(page.locator("form").getByRole("alert")).toHaveText(
    "Email atau kata sandi salah.",
  );
});

test("sign-up validates input on the server", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill("bukan-email");
  await page.getByLabel("Kata sandi", { exact: true }).fill("pendek");
  await page.getByLabel("Ulangi kata sandi").fill("berbeda");
  await page.getByRole("button", { name: "Daftar" }).click();

  await expect(
    page.getByText("Masukkan alamat email yang valid."),
  ).toBeVisible();
  await expect(page.getByText("Kata sandi minimal 8 karakter.")).toBeVisible();
  await expect(page).toHaveURL(/\/sign-up$/);
});

test("protected pages send signed-out visitors to sign in, then back", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email);
  await signOut(page);

  await page.goto("/account/update-password");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Faccount%2Fupdate-password$/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi").fill(PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/account\/update-password$/);
});

test("sign-in ignores an off-site next parameter", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email);
  await signOut(page);

  await page.goto("/sign-in?next=https://evil.example/phish");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi").fill(PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/localhost:3000\/(dashboard|onboarding)$/);
});

test("reset a forgotten password by email", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  const newPassword = "baru456789";
  await signUp(page, email);
  await confirmEmail(page, email);
  await signOut(page);

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Kirim tautan" }).click();
  await expect(page.locator("form").getByRole("status")).toContainText(
    "Jika email tersebut terdaftar",
  );

  const mail = await waitForEmail(email, "Atur ulang kata sandi");
  await openEmailLink(page, confirmLinkFrom(mail));
  await expect(page).toHaveURL(/\/account\/update-password$/);

  await page.getByLabel("Kata sandi baru").fill(newPassword);
  await page.getByLabel("Ulangi kata sandi").fill(newPassword);
  await page.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(page.locator("form").getByRole("status")).toHaveText(
    "Kata sandi Anda telah diperbarui.",
  );

  await page.goto("/");
  await signOut(page);
  await signIn(page, email, newPassword);
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("forgot-password does not reveal whether an account exists", async ({
  page,
}) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("tidak-ada-akun@example.com");
  await page.getByRole("button", { name: "Kirim tautan" }).click();
  await expect(page.locator("form").getByRole("status")).toContainText(
    "Jika email tersebut terdaftar",
  );
});

test("an invalid email link shows an error page after Continue", async ({
  page,
}) => {
  await openEmailLink(
    page,
    "/auth/confirm?token_hash=invalid&type=email&next=/dashboard",
  );
  await expect(page).toHaveURL(/\/auth\/error$/);
  await expect(
    page.getByRole("heading", { name: "Tautan tidak valid" }),
  ).toBeVisible();
});

test("link types our emails never send are refused", async ({ page }) => {
  for (const type of ["magiclink", "invite"]) {
    await page.goto(`/auth/confirm?token_hash=abc123&type=${type}`);
    await expect(page).toHaveURL(/\/auth\/error$/);
  }
});

test("opening an email link does not use the token until Continue", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  const link = confirmLinkFrom(await waitForEmail(email, "Konfirmasi email"));

  // A link scanner or prefetcher only performs GET requests.
  await page.goto(link);
  await page.goto(link);
  await expect(page.getByRole("link", { name: "Masuk" })).toBeVisible();

  await page.getByRole("button", { name: "Lanjutkan" }).click();
  // Signed in by the link; a new account is sent on to onboarding. Compare the
  // path only: the link's own query string also ends in `/onboarding`.
  await expect(page).toHaveURL((url) => url.pathname === "/onboarding");
});

test("an email link warns before switching a signed-in user to another account", async ({
  page,
  browser,
}, testInfo) => {
  const victim = uniqueEmail(testInfo);
  await signUp(page, victim);
  await confirmEmail(page, victim);

  // The attacker signs up in their own browser and sends their link to the victim.
  const attackerContext = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
  });
  const attacker = uniqueEmail(testInfo);
  await signUp(await attackerContext.newPage(), attacker);
  await attackerContext.close();
  const link = confirmLinkFrom(
    await waitForEmail(attacker, "Konfirmasi email"),
  );

  await page.goto(link);
  await expect(page.getByRole("note")).toContainText(
    `Anda sedang masuk sebagai ${victim}`,
  );
  // Nothing has changed until the victim chooses to continue.
  await page.goto("/dashboard");
  await expect(page.getByText(`Masuk sebagai ${victim}`)).toBeVisible();
});

test("an email link with an off-site next stays on this site", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  const link = new URL(
    confirmLinkFrom(await waitForEmail(email, "Konfirmasi email")),
  );
  link.searchParams.set("next", "//evil.example/phish");

  await openEmailLink(page, link.toString());
  await expect(page).toHaveURL(/localhost:3000\/(dashboard|onboarding)$/);
});

test("changing the password while signed in needs the current one", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await confirmEmail(page, email);
  await page.goto("/account/update-password");

  await page.getByLabel("Kata sandi saat ini").fill("bukan-sandinya1");
  await page.getByLabel("Kata sandi baru").fill("baru123456");
  await page.getByLabel("Ulangi kata sandi").fill("baru123456");
  await page.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(page.getByText("Kata sandi saat ini salah.")).toBeVisible();
  // A fresh bot-check token is fetched after each try (tokens are single-use).
  await expect(
    page.getByRole("button", { name: "Simpan kata sandi" }),
  ).toBeEnabled();

  await page.getByLabel("Kata sandi saat ini").fill(PASSWORD);
  await page.getByLabel("Kata sandi baru").fill("baru123456");
  await page.getByLabel("Ulangi kata sandi").fill("baru123456");
  await page.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(page.getByRole("status")).toContainText(/diperbarui|diubah/);
});
