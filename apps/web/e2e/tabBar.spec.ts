import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { signInThroughUi } from "./support/ui";

// Builds on the administrator the flow spec sets up
test("the tab bar stays fixed to the bottom of the screen and leaves the end of the page clear", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The tab bar is for phones");

  await signInThroughUi(page, admin.email, admin.password);
  // A short window, so the settings page scrolls
  await page.setViewportSize({ width: 412, height: 400 });
  await page.goto("/settings");
  const bar = page.locator(".tab-bar");
  const barBox = async () => (await bar.boundingBox())!;
  const viewportHeight = () => page.evaluate(() => window.innerHeight);

  await expect(bar).toBeVisible();
  expect((await barBox()).y + (await barBox()).height).toBeCloseTo(await viewportHeight(), 0);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect((await barBox()).y + (await barBox()).height).toBeCloseTo(await viewportHeight(), 0);
  const lastRow = (await page.locator("main").last().boundingBox())!;
  expect(lastRow.y + lastRow.height).toBeLessThanOrEqual((await barBox()).y + 1);

  // The browser's toolbar retracting makes the window taller; the bar follows the new bottom
  await page.setViewportSize({ width: 412, height: 460 });
  expect((await barBox()).y + (await barBox()).height).toBeCloseTo(await viewportHeight(), 0);
});
