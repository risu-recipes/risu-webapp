import { expect, test } from "@playwright/test";
import { adminApi, createUser, signedInApi } from "./support/api";
import { secretOf, totpCode } from "./support/totp";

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
