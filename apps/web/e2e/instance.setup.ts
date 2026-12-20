import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";

// The first run of a fresh instance happens once, so the setup project runs this before every spec; a retry would find the instance already set up
test.describe.configure({ retries: 0 });

test("a fresh instance leads to the setup, and the first account becomes the administrator", async ({ page }) => {
  await test.step("a fresh instance leads to the setup", async () => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/setup$/);
    await expect(page.getByRole("heading", { name: /set up Risu/ })).toBeVisible();
  });

  await test.step("the first account becomes the administrator and is signed in", async () => {
    await page.getByLabel("Name", { exact: true }).fill(admin.name);
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password", { exact: true }).fill(admin.password);
    await page.getByLabel("Repeat password").fill(admin.password);
    await page.getByRole("button", { name: "Set up Risu" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
  });
});
