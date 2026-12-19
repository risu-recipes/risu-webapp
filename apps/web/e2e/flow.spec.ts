import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { solidPng } from "./support/png";

// A retry would find the instance already set up, so it can only fail again
test.describe.configure({ retries: 0 });

// The first run of a fresh instance happens once, so only one of the two projects walks through it
test("set up the instance, cook up a recipe and shop for it", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  test.setTimeout(90_000);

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

  await test.step("create a recipe with a photo", async () => {
    await page.goto("/add-recipe");
    await page.getByLabel("Title").fill("Tomato soup");
    await page.getByLabel("Ingredient", { exact: true }).first().fill("Tomatoes");
    await page.getByLabel("Amount", { exact: true }).first().fill("500");
    await page.getByRole("button", { name: "Add step", exact: true }).click();
    await page.getByPlaceholder("Describe this step").first().fill("Simmer everything.");
    await page.locator("input[type=file]").first().setInputFiles({ name: "soup.png", mimeType: "image/png", buffer: solidPng() });
    await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible();
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect(page.getByRole("heading", { name: "Tomato soup" })).toBeVisible();
  });

  await test.step("the recipe is in the list and opens", async () => {
    await page.goto("/");
    await page.getByRole("link", { name: /Tomato soup/ }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect(page.getByText("Tomatoes")).toBeVisible();
  });

  await test.step("the recipe goes on the shopping list and an item is checked", async () => {
    await page.getByRole("button", { name: "Add to shopping list" }).click();
    await page.goto("/shopping-list");
    await expect(page.getByText("Tomatoes")).toBeVisible();
    await page.getByText("Tomatoes").click();
    await expect(page.getByRole("checkbox", { name: /Tomatoes/ })).toBeChecked();
    await expect(page.getByRole("button", { name: /In the cart/ })).toBeVisible();
  });

  await test.step("signing out leads to the login, and signing in brings everything back", async () => {
    await page.goto("/settings");
    await page.getByRole("option", { name: "Log out" }).click();
    await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();

    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password", { exact: true }).fill(admin.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Tomato soup/ })).toBeVisible();
  });
});
