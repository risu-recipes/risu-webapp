import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { signInThroughUi, swipeSheetDown } from "./support/ui";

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
    await expect(bread.getByText("2 servings")).toBeVisible();
    await page.getByRole("button", { name: "Bread list e2e options" }).click();
    const sheet = page.getByRole("dialog", { name: "Bread list e2e" });
    await sheet.getByRole("button", { name: /Increase/ }).click();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(bread.getByText("3 servings")).toBeVisible();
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
    await expect(page.getByRole("button", { name: "In the cart" })).toBeVisible();
    await page.getByRole("button", { name: "Clear the cart" }).click();
    await expect(page.getByText("Cleared 1 checked item")).toBeVisible();
    await expect(page.getByRole("button", { name: "In the cart" })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await page.getByRole("button", { name: "In the cart" }).click();
    await page.getByText("Sugar").click();
    await expect(page.getByRole("button", { name: "In the cart" })).toHaveCount(0);
  });

  await test.step("removing a recipe can be undone", async () => {
    await page.getByRole("button", { name: "Cake list e2e options" }).click();
    await page.getByRole("option", { name: "Remove from list" }).click();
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
    await page.getByRole("button", { name: "Options for oat milk" }).click();
    await page.getByRole("option", { name: "Remove from list" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(milk).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(milk).toBeVisible();
  });

  await test.step("a typo in your own item is fixed in its sheet", async () => {
    await page.getByRole("button", { name: "Options for oat milk" }).click();
    const field = page.getByRole("textbox", { name: "Item", exact: true });
    await expect(field).toHaveValue("2 l oat milk");
    await field.fill("3 l oat drink");
    await field.press("Enter");
    await expect(page.getByRole("checkbox", { name: /oat drink/ })).toBeVisible();
    await expect(page.getByText("3 l", { exact: true })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /oat milk/ })).toHaveCount(0);
  });

  await test.step("the list is cleared from the menu and comes back with undo", async () => {
    await page.getByRole("button", { name: "List options" }).click();
    await page.getByRole("option", { name: "Clear list" }).click();
    await expect(page.getByText("Cleared the shopping list")).toBeVisible();
    await expect(page.getByText(/Your shopping list is empty/)).toBeVisible();
    await expect(page.getByRole("button", { name: "List options" })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("link", { name: "Bread list e2e" })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /oat drink/ })).toBeVisible();
  });
});

test("on a small phone long names and units keep their place, and a sheet keeps what is typed", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  const longName = "Lactose free organic whole milk from the farm shop next door";
  const api = await adminApi();
  await api.post("/api/v1/shopping-list/clear");
  const crescentsId = await createRecipe(api, { title: "Vanilla crescents e2e", servings: 24, makes: "medium sized vanilla crescent cookies", ingredients: [{ name: "Almonds", amount: 100, unit: "g" }] });
  expect((await api.post("/api/v1/shopping-list/recipes", { data: { recipeId: crescentsId, amountMultiplier: 1 } })).ok()).toBe(true);
  expect((await api.post("/api/v1/shopping-list/items", { data: { name: longName, amount: 2, unit: "l" } })).ok()).toBe(true);
  const listed = async () => (await (await api.get("/api/v1/shopping-list")).json()) as { manual: { id: string; checked: boolean }[]; recipes: { amountMultiplier: number }[] };

  await page.setViewportSize({ width: 360, height: 740 });
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/shopping-list");
  const row = page.locator(".shopping-row").filter({ hasText: longName });
  const more = row.getByRole("button", { name: `Options for ${longName}` });

  await test.step("the whole name shows beside the amount and the ⋯, in both views", async () => {
    for (const view of ["By recipe", "Merged"]) {
      await page.getByRole("radio", { name: view }).click();
      const [name, amount, button, card] = await Promise.all([row.getByText(longName), row.getByText("2 l", { exact: true }), more, page.locator("[data-slot=card]").filter({ has: row })].map(async (locator) => (await locator.boundingBox())!));
      expect(name.x + name.width).toBeLessThanOrEqual(amount.x);
      expect(amount.x + amount.width).toBeLessThanOrEqual(button.x);
      expect(button.x + button.width).toBeLessThanOrEqual(card.x + card.width);
      expect(Math.min(button.width, button.height)).toBeGreaterThanOrEqual(40);
      const label = (await row.locator(".checkbox--row").boundingBox())!;
      expect(label.x + label.width).toBeLessThanOrEqual(button.x);
    }
    await page.getByRole("radio", { name: "By recipe" }).click();
  });

  await test.step("a long word for what a recipe makes leaves room for its title and the ⋯", async () => {
    const card = groupOf(page, "Vanilla crescents e2e");
    const [link, button, box] = await Promise.all([card.getByRole("link"), card.getByRole("button", { name: "Vanilla crescents e2e options" }), card].map(async (locator) => (await locator.boundingBox())!));
    expect(link.width).toBeGreaterThan(110);
    expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width);
  });

  await test.step("servings typed before the sheet is swiped away count, also with Escape", async () => {
    const sheet = page.getByRole("dialog", { name: "Vanilla crescents e2e" });
    for (const [typed, close] of [["36", () => swipeSheetDown(page, sheet)], ["48", () => page.keyboard.press("Escape")]] as const) {
      await page.getByRole("button", { name: "Vanilla crescents e2e options" }).tap();
      await sheet.getByRole("textbox").fill(typed);
      await close();
      await expect(sheet).toHaveCount(0);
      await expect.poll(async () => (await listed()).recipes[0]!.amountMultiplier).toBe(Number(typed) / 24);
    }
  });

  await test.step("the sheet of an item stays when somebody else ticks the item", async () => {
    await more.tap();
    const field = page.getByRole("dialog", { name: "Edit item" }).getByRole("textbox", { name: "Item" });
    await field.fill("3 l milk");
    const [item] = (await listed()).manual;
    expect((await api.post("/api/v1/shopping-list/items/check", { data: { ids: [item!.id], checked: true } })).ok()).toBe(true);
    await expect(row).toHaveCount(0);
    await expect(field).toHaveValue("3 l milk");
    await page.getByRole("button", { name: "Save" }).click();
    await page.getByRole("button", { name: "In the cart" }).click();
    await expect(page.getByRole("checkbox", { name: "milk 3 l" })).toBeChecked();
  });

  await test.step("tapping an own item ticks and unticks it anywhere on the row", async () => {
    await page.getByText("milk", { exact: true }).tap();
    await expect(page.getByRole("checkbox", { name: "milk 3 l" })).not.toBeChecked();
    await page.getByText("3 l", { exact: true }).tap();
    await expect(page.getByRole("button", { name: "In the cart" })).toBeVisible();
  });
  await api.post("/api/v1/shopping-list/clear");
  await api.delete(`/api/v1/recipes/${crescentsId}`);
  await api.dispose();
});
