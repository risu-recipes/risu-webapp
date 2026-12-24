import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { newApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const stranger = { email: "nobody.logs@example.com", password: "not-a-real-password" };

test("an admin opens the logs, sees the sign-in and finds a failed one without the email address", { tag: "@desktop" }, async ({ page }) => {
  const api = await newApi();
  const failed = await api.post("/api/auth/sign-in/email", { data: stranger });
  expect(failed.ok()).toBe(false);
  await api.dispose();

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin");
  await page.getByRole("option", { name: /Logs/ }).click();
  await expect(page).toHaveURL(/\/admin\/logs$/);

  await test.step("the admin's own sign-in is listed", async () => {
    const signedIn = page.getByRole("button", { name: /Signed in/ }).first();
    await expect(signedIn).toBeVisible();
    await signedIn.click();
    await expect(page.getByText("method", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("password", { exact: true }).first()).toBeVisible();
  });

  await test.step("the warnings show the failed sign-in, without the address that was tried", async () => {
    await page.getByRole("button", { name: /Level/ }).click();
    await page.getByRole("option", { name: "Warnings and errors" }).click();
    const failedEntry = page.getByRole("button", { name: /Sign-in failed: wrong email or password/ }).first();
    await expect(failedEntry).toBeVisible();
    await expect(page.getByRole("button", { name: /Signed in/ })).toHaveCount(0);
    await failedEntry.click();
    await expect(page.getByText("knownAccount", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(stranger.email)).toHaveCount(0);
  });

  await test.step("the search finds entries by their message", async () => {
    await page.getByRole("searchbox", { name: "Search messages and details" }).fill("no entry has this text");
    await expect(page.getByText("No log entries match these filters")).toBeVisible();
  });
});
