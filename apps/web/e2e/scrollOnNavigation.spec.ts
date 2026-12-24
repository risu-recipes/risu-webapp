import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { signInThroughUi } from "./support/ui";

// Builds on the administrator the flow spec sets up
test("a settings page opened from a scrolled one starts at the top, and going back keeps the place", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");

  await signInThroughUi(page, admin.email, admin.password);
  // A short window, so the settings page scrolls far past the height of the pages under it
  await page.setViewportSize({ width: 412, height: 150 });
  await page.goto("/settings");
  const row = page.getByRole("option", { name: "Account & security" });
  const scrollDown = () => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

  // Once opened, the page is loaded, so the next visit shows no loading screen that would reset the scroll
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await expect(page.getByRole("heading", { level: 1, name: "Account & security" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/settings$/);

  await scrollDown();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  const left = await page.evaluate(() => window.scrollY);

  await row.click();
  await expect(page).toHaveURL(/\/settings\/account$/);
  await expect(page.getByRole("heading", { level: 1, name: "Account & security" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Back" })).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await page.goBack();
  await expect(page).toHaveURL(/\/settings$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(left - 5);
});
