import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";

/** Signs in through the login page and waits for the start page */
export async function signInThroughUi(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
}

/** The filter button lies fully inside its search field (on a narrow phone it was once pushed out of it) */
export async function expectFilterButtonInsideSearch(page: Page): Promise<void> {
  const button = await boxOf(page.getByRole("button", { name: "Filter and sort" }));
  const field = await boxOf(page.locator(".search-field__group").filter({ has: page.getByRole("button", { name: "Filter and sort" }) }));
  expect(button.width).toBeGreaterThanOrEqual(32);
  expect(button.x).toBeGreaterThanOrEqual(field.x);
  expect(button.x + button.width).toBeLessThanOrEqual(field.x + field.width);
}

async function boxOf(locator: Locator) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}
