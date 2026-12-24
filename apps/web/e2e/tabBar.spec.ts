import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createUser } from "./support/api";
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

test("the settings page ends with the app footer, naming the version the server runs, above the tab bar", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The tab bar is for phones");

  await signInThroughUi(page, admin.email, admin.password);
  await page.setViewportSize({ width: 412, height: 400 });
  await page.goto("/settings");
  const { version } = await (await page.request.get("/api/v1/instance")).json();
  const footer = page.getByTestId("page-footer");
  await expect(footer).toContainText("Risu");
  await expect(footer).toContainText(version);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const box = (await footer.boundingBox())!;
  const bar = (await page.locator(".tab-bar").boundingBox())!;
  // Room between the footer and the bar, so the last row never sits on the bottom edge
  expect(bar.y - (box.y + box.height)).toBeGreaterThanOrEqual(20);
});

test("a short page keeps the footer out of sight until scrolling down, and what follows an empty state in sight", async ({ page }, testInfo) => {
  // Someone new, so the notifications page is the empty state
  const person = { name: "Nell", email: `nell-${testInfo.project.name}@example.com`, password: "nell-password-123" };
  const api = await adminApi();
  await createUser(api, person);
  await api.dispose();

  await signInThroughUi(page, person.email, person.password);
  await page.goto("/notifications");
  await expect(page.getByRole("heading", { name: "No notifications" })).toBeVisible();
  // The text of the empty state is not pushed below the first screen, and the settings sit in the top bar
  await expect(page.getByText("When something needs your attention, it shows up here.")).toBeInViewport();
  await expect(page.getByRole("link", { name: "Notification settings" })).toBeInViewport();
  const footer = page.getByTestId("page-footer");
  await expect(footer).toBeAttached();
  await expect(footer).not.toBeInViewport();

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(footer).toBeInViewport();
});
