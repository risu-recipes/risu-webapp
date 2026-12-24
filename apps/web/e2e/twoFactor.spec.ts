import { expect, test } from "@playwright/test";
import { admin as adminAccount } from "./support/accounts";
import { adminApi, createUser, signedInApi } from "./support/api";
import { secretOf, totpCode } from "./support/totp";
import { signInThroughUi } from "./support/ui";

const user = { name: "Mia", email: "mia@example.com", password: "tomato-soup-2027" };

test("signing in asks for the authenticator code", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const admin = await adminApi();
  await createUser(admin, user);
  await admin.dispose();

  // Turn 2FA on through the API: enabling hands out the secret, the first valid code confirms it
  const api = await signedInApi(user.email, user.password);
  const enabled = await api.post("/api/auth/two-factor/enable", { data: { password: user.password } });
  expect(enabled.ok()).toBe(true);
  const { totpURI } = await enabled.json();
  const secret = secretOf(totpURI);
  const confirmed = await api.post("/api/auth/two-factor/verify-totp", { data: { code: totpCode(secret) } });
  expect(confirmed.ok()).toBe(true);
  await api.dispose();

  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/login\/2fa$/);

  await test.step("a wrong code is refused", async () => {
    await page.getByLabel("6-digit code").fill("000000");
    await expect(page.getByRole("alert")).toContainText("This code is not right");
  });

  await test.step("the right code signs in as soon as it is complete", async () => {
    await page.getByLabel("6-digit code").fill(totpCode(secret));
    await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
  });
});

test("an admin turns off the 2FA of someone who lost the authenticator", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const lost = { name: "Lena", email: "lena@example.com", password: "tomato-soup-2027" };
  const admin = await adminApi();
  await createUser(admin, lost);
  await admin.dispose();
  const api = await signedInApi(lost.email, lost.password);
  const enabled = await api.post("/api/auth/two-factor/enable", { data: { password: lost.password } });
  const secret = secretOf((await enabled.json()).totpURI);
  expect((await api.post("/api/auth/two-factor/verify-totp", { data: { code: totpCode(secret) } })).ok()).toBe(true);
  await api.dispose();

  await signInThroughUi(page, adminAccount.email, adminAccount.password);
  await page.goto("/admin/users");
  await page.getByRole("searchbox", { name: "Search by name, username or email" }).fill("lena@");
  const row = page.getByRole("option", { name: /Lena/ });
  await expect(row.getByText("2FA", { exact: true })).toBeVisible();
  await row.click();
  await page.getByRole("option", { name: "Turn off 2FA" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Turn off 2FA" }).click();
  await expect(page.getByText("Two-factor authentication turned off")).toBeVisible();
  await expect(page.getByRole("option", { name: "Turn off 2FA" })).toHaveCount(0);

  await test.step("the password alone signs in now", async () => {
    await page.context().clearCookies();
    await signInThroughUi(page, lost.email, lost.password);
  });
});
