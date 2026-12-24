import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createUser } from "./support/api";
import { totpCode } from "./support/totp";
import { signInThroughUi } from "./support/ui";

const user = { name: "Tess", email: "tess@example.com", password: "tomato-soup-2027" };

test("a user turns on two-factor on the account page and signs in with the code", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const api = await adminApi();
  await createUser(api, user);
  await api.dispose();

  await signInThroughUi(page, user.email, user.password);
  await page.goto("/settings/account");
  await expect(page.getByRole("option", { name: /^Two-factor/ })).toContainText("Off");
  await page.getByRole("option", { name: /^Two-factor/ }).click();
  await expect(page.getByText("Two-factor is off")).toBeVisible();
  await page.getByRole("button", { name: "Set up" }).click();
  await expect(page).toHaveURL(/\/settings\/account\/two-factor\/setup$/);

  const secret = await test.step("confirm the password and read the key shown next to the QR code", async () => {
    await page.getByLabel("Current password").fill(user.password);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("img", { name: "QR code for your authenticator app" })).toBeVisible();
    // The backup codes wait until it is on
    await expect(page.getByRole("list", { name: "Save your backup codes" })).toHaveCount(0);
    return ((await page.getByTestId("totp-secret").textContent()) ?? "").replaceAll(" ", "");
  });

  await test.step("the first code from the app turns it on", async () => {
    await page.getByLabel("Code from the app").fill(totpCode(secret));
    await page.getByRole("button", { name: "Turn on" }).click();
  });

  await test.step("the backup codes come in a step of their own, and Done leaves", async () => {
    await expect(page.getByRole("heading", { name: "Save your backup codes" })).toBeVisible();
    await expect(page).toHaveURL(/\/settings\/account\/two-factor\/setup$/);
    await expect(page.getByRole("list", { name: "Save your backup codes" }).getByRole("listitem")).toHaveCount(10);
    await expect(page.getByRole("button", { name: "Download" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy" })).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page).toHaveURL(/\/settings\/account\/two-factor$/);
    await expect(page.getByText("Two-factor is on")).toBeVisible();
    await expect(page.getByRole("option", { name: "New backup codes" })).toBeVisible();
  });

  await test.step("the next sign-in asks for the code", async () => {
    await page.goto("/settings");
    await page.getByRole("option", { name: "Log out" }).click();
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/login\/2fa$/);
    await page.getByLabel("6-digit code").fill(totpCode(secret));
    await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
  });

  await test.step("Devices shows this browser as the current session", async () => {
    await page.goto("/settings/account");
    await expect(page.getByRole("option", { name: /^Two-factor/ })).toContainText("On");
    await page.getByRole("option", { name: /^Devices/ }).click();
    await expect(page).toHaveURL(/\/settings\/account\/devices$/);
    await expect(page.getByText("Current")).toBeVisible();
  });
});

test("the old security address lands on the account page and keeps the query and the hash", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/settings/security?from=email#sessions");
  await expect(page).toHaveURL(/\/settings\/account\?from=email#sessions$/);
  await expect(page.getByRole("heading", { level: 1, name: "Account & security" })).toBeVisible();
});
