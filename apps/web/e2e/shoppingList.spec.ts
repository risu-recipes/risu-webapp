import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { signInThroughUi } from "./support/ui";

const groupOf = (page: Page, title: string): Locator => page.locator("[data-slot=card]").filter({ has: page.getByRole("link", { name: title }) });

// Builds on the instance and the administrator the flow spec sets up
test("shop from the list: servings, merged view, checking, undo and your own items", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  test.setTimeout(120_000);

  const api = await adminApi();
  await api.post("/api/v1/shopping-list/clear");
  const breadId = await createRecipe(api, {
    title: "Bread list e2e",
    servings: 2,
    ingredients: [{ name: "Flour", amount: 200, unit: "g" }, { name: "Yeast", amount: 7, unit: "g" }],
  });
  const cakeId = await createRecipe(api, {
    title: "Cake list e2e",
    servings: 4,
    ingredients: [{ name: "Flour", amount: 300, unit: "g" }, { name: "Sugar", amount: 100, unit: "g" }],
  });
  await api.dispose();

  await signInThroughUi(page, admin.email, admin.password);

  await test.step("recipes go on the list from their pages", async () => {
    for (const id of [breadId, cakeId]) {
      await page.goto(`/recipe/${id}`);
      await page.getByRole("button", { name: "Add to shopping list" }).click();
      await expect(page.getByRole("button", { name: "Added to shopping list" })).toBeVisible();
    }
    await page.goto("/shopping-list");
    await expect(page.getByRole("link", { name: "Bread list e2e" })).toBeVisible();
    await expect(groupOf(page, "Bread list e2e").getByText("200 g")).toBeVisible();
  });

  await test.step("the servings of a recipe scale its amounts", async () => {
    const bread = groupOf(page, "Bread list e2e");
    await bread.getByRole("button", { name: /Increase/ }).click();
    await expect(bread.getByText("300 g")).toBeVisible();
    await expect(bread.getByText("10.5 g")).toBeVisible();
    await expect.poll(async () => {
      const list = await (await page.request.get("/api/v1/shopping-list")).json();
      return list.recipes.find((group: { recipeTitle: string }) => group.recipeTitle === "Bread list e2e").amountMultiplier;
    }).toBe(1.5);
  });

  await test.step("the merged view adds the same food up, by aisle", async () => {
    await page.getByRole("radio", { name: "Merged" }).click();
    const pantry = page.getByRole("region", { name: "Pantry" });
    await expect(pantry).toBeVisible();
    await expect(pantry.getByText("from Bread list e2e, Cake list e2e")).toBeVisible();
    await expect(pantry.getByText("600 g")).toBeVisible();
    await expect(page.getByRole("link", { name: "Bread list e2e" })).toHaveCount(0);
    await page.getByRole("radio", { name: "By recipe" }).click();
  });

  await test.step("an item is checked, cleared and brought back with undo", async () => {
    await page.getByText("Sugar").click();
    await expect(page.getByRole("button", { name: "In the cart (1)" })).toBeVisible();
    await page.getByRole("button", { name: "Clear checked (1)" }).click();
    await expect(page.getByText("Cleared 1 checked item")).toBeVisible();
    await expect(page.getByRole("button", { name: "In the cart (1)" })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("button", { name: "In the cart (1)" })).toBeVisible();
    await page.getByText("Sugar").click();
    await expect(page.getByRole("button", { name: "In the cart (1)" })).toHaveCount(0);
  });

  await test.step("removing a recipe can be undone", async () => {
    await page.getByRole("button", { name: "Remove Cake list e2e from the list" }).click();
    await expect(page.getByText("Removed “Cake list e2e”")).toBeVisible();
    await expect(page.getByRole("link", { name: "Cake list e2e" })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("link", { name: "Cake list e2e" })).toBeVisible();
  });

  await test.step("an item of your own goes into its own group", async () => {
    await page.getByRole("textbox", { name: "Add an item" }).fill("2 l oat milk");
    await page.getByRole("textbox", { name: "Add an item" }).press("Enter");
    await expect(page.getByText("Other items")).toBeVisible();
    const milk = page.getByRole("checkbox", { name: /oat milk/ });
    await expect(milk).toBeVisible();
    await expect(page.getByText("2 l", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Delete oat milk" }).click();
    await expect(milk).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(milk).toBeVisible();
  });

  await test.step("a typo in your own item is fixed in place", async () => {
    await page.getByRole("button", { name: "Edit oat milk" }).click();
    const field = page.getByRole("textbox", { name: "Change oat milk" });
    await expect(field).toHaveValue("2 l oat milk");
    await field.fill("3 l oat drink");
    await field.press("Enter");
    await expect(page.getByRole("checkbox", { name: /oat drink/ })).toBeVisible();
    await expect(page.getByText("3 l", { exact: true })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /oat milk/ })).toHaveCount(0);
  });

  await test.step("the list is cleared from the menu and comes back with undo", async () => {
    await page.getByRole("button", { name: "List options" }).click();
    await page.getByRole("menuitem", { name: "Clear list" }).click();
    await expect(page.getByText("Cleared the shopping list")).toBeVisible();
    await expect(page.getByText(/Your shopping list is empty/)).toBeVisible();
    await expect(page.getByRole("button", { name: "List options" })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("link", { name: "Bread list e2e" })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /oat drink/ })).toBeVisible();
  });
});
