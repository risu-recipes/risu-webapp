import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { adminApi, createRecipe, createUser, newApi, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

// Own account, so desktop specs do not touch other specs' data
const person = { name: "Dora Desktop", email: "dora.desktop@example.com", password: "desktop-horse-battery" };

test.describe("on a desktop screen", { tag: "@desktop" }, () => {
  const topBar = (page: Page) => page.getByRole("navigation", { name: "Main" });

  test.beforeAll(async () => {
    // A worker that restarts after a failed test runs this again, so the account may be there already
    const api = await adminApi();
    const known = await (await newApi()).post("/api/auth/sign-in/email", { data: person });
    if (known.ok()) return;
    await createUser(api, person);
    const own = await signedInApi(person.email, person.password);
    await createRecipe(own, { title: "Desktop Pasta", ingredients: [{ name: "Spaghetti", amount: 250, unit: "g" }] });
    await createRecipe(own, { title: "Desktop Stew" });
  });

  test("signing in lands on the recipe list with the top bar, not the tab bar", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
    await signInThroughUi(page, person.email, person.password);
    await expect(topBar(page).getByRole("link", { name: "Plan" })).toBeVisible();
    await expect(topBar(page).getByRole("link", { name: "Settings" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Add recipe" })).toBeVisible();
    await expect(page.locator(".tab-bar")).toBeHidden();
  });

  test("the squirrel in the top bar looks up while hovered", async ({ page }) => {
    await signInThroughUi(page, person.email, person.password);
    const logo = page.getByRole("banner").getByRole("link", { name: "Risu" }).locator("svg");
    const head = logo.locator("path").nth(1);
    const rest = await head.getAttribute("d");
    await logo.hover();
    await expect(head).not.toHaveAttribute("d", rest!);
    await page.mouse.move(700, 500);
    await expect(head).toHaveAttribute("d", rest!);
  });

  test("the recipe list searches and opens a recipe in the wide layout", async ({ page }) => {
    await signInThroughUi(page, person.email, person.password);
    await expect(page.getByRole("link", { name: /Desktop Pasta/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Desktop Stew/ })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search recipes" }).fill("pasta");
    await expect(page.getByRole("link", { name: /Desktop Stew/ })).toHaveCount(0);
    await page.getByRole("link", { name: /Desktop Pasta/ }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect(page.getByRole("heading", { name: "Desktop Pasta" })).toBeVisible();
    await expect(page.getByText("Spaghetti")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("the recipe editor writes a recipe and the recipe page shows it", async ({ page }) => {
    await signInThroughUi(page, person.email, person.password);
    await page.getByRole("link", { name: "Add recipe" }).click();
    await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page.getByText("Check the recipe before saving")).toBeVisible();
    await page.getByLabel("Title").fill("Desktop Soup");
    await page.getByLabel("Ingredient", { exact: true }).first().fill("Leeks");
    await page.getByLabel("Amount", { exact: true }).first().fill("3");
    await page.getByRole("button", { name: "Add step", exact: true }).click();
    await page.getByPlaceholder("Describe this step").first().fill("Simmer the leeks.");
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect(page.getByRole("heading", { name: "Desktop Soup" })).toBeVisible();
    await expect(page.getByText("Simmer the leeks.")).toBeVisible();
  });

  test("the meal plan takes a meal in a modal dialog", async ({ page }) => {
    await signInThroughUi(page, person.email, person.password);
    await topBar(page).getByRole("link", { name: "Plan" }).click();
    await expect(page.getByRole("heading", { name: "Plan" })).toBeVisible();
    await page.getByRole("button", { name: /Add recipe for Dinner/ }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("searchbox", { name: "Search recipes" }).fill("Desktop Pa");
    await expect(dialog.getByRole("button", { name: /Desktop Stew/ })).toHaveCount(0);
    await dialog.getByRole("button", { name: /Desktop Pasta/ }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: /Desktop Pasta/ })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: /Desktop Pasta/ })).toBeVisible();
  });
});
