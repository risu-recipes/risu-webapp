import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const reporter = { name: "Rita", email: "rita.reporter@example.com", password: "plum-cake-2027" };

const unreadOf = async (api: APIRequestContext) => (await (await api.get("/api/v1/notifications/unread-count")).json()).unread as number;

/** A report on one of the admin's public recipes gives every admin a notification */
async function report(api: APIRequestContext, recipeId: string): Promise<void> {
  const response = await api.post("/api/v1/reports", { data: { targetType: "recipe", targetId: recipeId, reason: "spam" } });
  expect(response.status()).toBe(201);
}

// Builds on the instance and the administrator the flow spec sets up
test("a report notifies the admin: the badge counts it, live, and reading clears it", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const api = await adminApi();
  await createUser(api, reporter);
  const reporterApi = await signedInApi(reporter.email, reporter.password);
  const first = await createRecipe(api, { title: "Reported soup", visibility: "public" });
  const second = await createRecipe(api, { title: "Reported stew", visibility: "public" });
  const before = await unreadOf(api);

  await signInThroughUi(page, admin.email, admin.password);

  await test.step("the Settings tab names the unread count, and a new one arrives live", async () => {
    await report(reporterApi, first);
    const tab = (count: number) => page.getByRole("link", { name: count === 0 ? "Settings" : `Settings, ${count} unread`, exact: true });
    await page.reload();
    await expect(tab(before + 1)).toBeVisible();
    await report(reporterApi, second);
    await expect(tab(before + 2)).toBeVisible();
  });

  await test.step("the Settings page shows the count and leads to the notifications", async () => {
    await page.goto("/settings");
    await expect(page.getByRole("option", { name: `Notifications, ${before + 2} new` })).toBeVisible();
    await page.getByRole("option", { name: /^Notifications/ }).click();
    await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
  });

  await test.step("each report is a row with a link to the admin reports", async () => {
    await expect(page.getByText("New report about Reported soup")).toBeVisible();
    await expect(page.getByText("New report about Reported stew")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open reports" }).first()).toHaveAttribute("href", "/admin/reports");
  });

  await test.step("reading one by its dot lowers the badge", async () => {
    await page.getByRole("button", { name: "Mark as read" }).first().click();
    await expect.poll(() => unreadOf(api)).toBe(before + 1);
    await expect(page.getByRole("link", { name: `Settings, ${before + 1} unread`, exact: true })).toBeVisible();
  });

  await test.step("marking all read clears the badge", async () => {
    await page.getByRole("button", { name: "Mark all read" }).click();
    await expect(page.getByRole("link", { name: "Settings", exact: true })).toBeVisible();
    expect(await unreadOf(api)).toBe(0);
  });

  await test.step("a notification can be deleted", async () => {
    await page.getByRole("button", { name: "Delete notification" }).first().click();
    await expect(page.getByText("New report about Reported stew")).toHaveCount(0);
  });

  await test.step("the settings page of the notification kinds shows the admin's kinds and the missing email", async () => {
    await page.goto("/settings/notifications");
    await expect(page.getByText("Email is not set up on this server")).toBeVisible();
    const inApp = () => page.getByRole("switch", { name: "New reports in the app" });
    await expect(inApp()).toBeChecked();
    await expect(page.getByRole("switch", { name: "Emails" })).toBeDisabled();
    // The input is visually hidden; the switch around it is what a finger taps
    await page.locator("label").filter({ has: inApp() }).click();
    await expect(inApp()).not.toBeChecked();
    await page.reload();
    await expect(inApp()).not.toBeChecked();
  });
});
