import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe, createUser } from "./support/api";
import { signInThroughUi } from "./support/ui";

const rieke = { name: "Rieke", email: "rieke.scroll@example.com", password: "correct-horse-battery" };

// Builds on the administrator the flow spec sets up
test("a settings page opened from a scrolled one starts at the top, and going back keeps the place", async ({ page }) => {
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

test("Discover is as long again after going back from a recipe far down, with that recipe on screen", async ({ page }) => {
  test.setTimeout(90_000);
  const api = await adminApi();
  // Discover leaves out one's own recipes, so another account looks at the administrator's
  await createUser(api, rieke);
  // Three pages of 24
  const recipeIds: string[] = [];
  for (let number = 1; number <= 60; number++) {
    recipeIds.push(await createRecipe(api, { title: `Scrollback stew ${String(number).padStart(2, "0")}`, visibility: "public" }));
  }

  try {
    await signInThroughUi(page, rieke.email, rieke.password);
    await page.goto("/discover?q=Scrollback");
    const cards = page.getByRole("link", { name: /Scrollback stew/ });
    await expect(cards).toHaveCount(24);
    await page.getByRole("button", { name: "Show more" }).click();
    await expect(cards).toHaveCount(48);
    await page.getByRole("button", { name: "Show more" }).click();
    await expect(cards).toHaveCount(60);

    const opened = cards.nth(55);
    const address = (await opened.getAttribute("href"))!;
    await opened.scrollIntoViewIfNeeded();
    await opened.click();
    await expect(page).toHaveURL(new RegExp(`${address}$`));
    await expect(page.getByRole("heading", { level: 1, name: /Scrollback stew/ })).toBeVisible();

    const requests: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname === "/api/v1/discover") requests.push(url.search);
    });
    await page.goBack();
    await expect(cards).toHaveCount(60);
    await expect(page.locator(`a[href="${address}"]`)).toBeInViewport();
    // The three pages come back in one answer
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("pageSize=72");
  } finally {
    for (const id of recipeIds) await api.delete(`/api/v1/recipes/${id}`);
    await api.dispose();
  }
});
