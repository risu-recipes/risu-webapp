import { expect, test } from "@playwright/test";
import { branding } from "@risu/shared/branding";

test("the health endpoint reports a working database", { tag: "@desktop" }, async ({ request }) => {
  const response = await request.get("/api/v1/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ status: "ok", database: "ok" });
});

test("the app is served with its title", { tag: "@desktop" }, async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(branding.name);
  await expect(page.locator("#root")).not.toBeEmpty();
});

test("a deep link serves the app instead of a server 404", { tag: "@desktop" }, async ({ page }) => {
  const response = await page.goto("/recipes/does-not-exist");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(branding.name);
  await expect(page.locator("#root")).not.toBeEmpty();
});

test("an unknown API path answers with a JSON 404", { tag: "@desktop" }, async ({ request }) => {
  const response = await request.get("/api/nope");
  expect(response.status()).toBe(404);
  expect(response.headers()["content-type"]).toContain("application/json");
  expect(await response.json()).toEqual({ error: "not_found" });
});
