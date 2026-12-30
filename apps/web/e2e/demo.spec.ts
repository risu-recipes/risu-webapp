import type { Page } from "@playwright/test";
import type { OwnInstance } from "./support/ownInstance";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { createRecipe, signedInApi } from "./support/api";
import { startOwnInstance } from "./support/ownInstance";
import { chooseHowToAdd } from "./support/ui";

const demo = { email: "demo@example.com", password: "demo-password" };
const refusal = "This is a demo, you can't do that.";

let dataDir: string;
let instance: OwnInstance | undefined;

test.beforeAll(async () => {
  test.setTimeout(60_000);
  dataDir = mkdtempSync(path.join(tmpdir(), "risu-e2e-demo-data-"));
  const env = { RISU_STORAGE_DATA_DIR: dataDir };

  // The account and what it shows are made before the mode is on
  const open = await startOwnInstance("demo", { ...env, RISU_AUTH_INITIAL_ADMIN_EMAIL: demo.email, RISU_AUTH_INITIAL_ADMIN_PASSWORD: demo.password });
  try {
    const api = await signedInApi(demo.email, demo.password, open.baseURL);
    await createRecipe(api, { title: "Demo soup" });
    expect((await api.post("/api/v1/shopping-list/items", { data: { name: "Oat milk" } })).ok()).toBe(true);
    await api.dispose();
  } finally {
    await open.stop();
  }

  instance = await startOwnInstance("demo", { ...env, RISU_DEMO_ENABLED: "true", RISU_DEMO_EMAIL: demo.email, RISU_DEMO_PASSWORD: demo.password });
});

test.afterAll(async () => {
  await instance?.stop();
  rmSync(dataDir, { recursive: true, force: true });
});

async function enterDemo(page: Page): Promise<void> {
  await page.goto(`${instance!.baseURL}/login`);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
}

test("opens signed in with one press", async ({ page }) => {
  await page.goto(`${instance!.baseURL}/login`);
  await expect(page.getByLabel("Email")).toHaveValue(demo.email);
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue(demo.password);

  // The app tries to save the browser's time zone, which nobody asked for, so the refusal stays silent
  const timeZoneSave = page.waitForResponse((response) => response.url().endsWith("/api/v1/me/preferences"));
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("link", { name: "Demo soup" })).toBeVisible();
  expect((await timeZoneSave).status()).toBe(409);
  await expect(page.locator("[data-slot=toast]")).toHaveCount(0);
  await expect(page.getByText(refusal)).toHaveCount(0);
});

test("keeps what was typed when saving is refused", async ({ page }) => {
  await enterDemo(page);
  await chooseHowToAdd(page, "Manually");
  await page.getByLabel("Title").fill("Test soup");
  await page.getByLabel("Ingredient", { exact: true }).first().fill("Water");
  await page.getByRole("button", { name: "Add step", exact: true }).click();
  await page.getByPlaceholder("Describe this step").fill("Boil it.");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByText(refusal)).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Test soup");
  await expect(page).toHaveURL(/\/add-recipe$/);
});

test("takes back a tick on the shopping list", async ({ page }) => {
  await enterDemo(page);
  await page.goto(`${instance!.baseURL}/shopping-list`);
  await page.getByText("Oat milk").click();
  await expect(page.getByText(refusal)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Oat milk/ })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "In the cart" })).toHaveCount(0);
});

test("refuses a password change with the same message", async ({ page }) => {
  await enterDemo(page);
  await page.goto(`${instance!.baseURL}/settings/account`);
  await page.getByRole("option", { name: "Password" }).click();
  await page.getByLabel("Current password").fill(demo.password);
  await page.getByLabel("New password", { exact: true }).fill("another-password-2027");
  await page.getByLabel("Confirm new password").fill("another-password-2027");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByText(refusal)).toBeVisible();
  await expect(page.getByLabel("Current password")).toHaveValue(demo.password);
});

test("tries live updates at most once", async ({ page }) => {
  let attempts = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/v1/live") attempts++;
  });
  await enterDemo(page);
  // Longer than the first waits before a retry
  await page.waitForTimeout(5000);
  expect(attempts).toBeLessThanOrEqual(1);
});
