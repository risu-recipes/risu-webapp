import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { longPress, signInThroughUi, touchScroll } from "./support/ui";

const row = (page: Page, title: string) => page.getByRole("link", { name: new RegExp(title) });
const box = (page: Page, title: string) => page.getByRole("checkbox", { name: new RegExp(title) });
const count = (page: Page, number: number) => page.getByRole("status").getByText(`${number} selected`, { exact: true });
const searchField = (page: Page) => page.getByRole("searchbox", { name: "Search recipes" });

test("hold a recipe to select several, and back, a reload or an action end it", async ({ page }) => {
  test.setTimeout(120_000);
  const rosa = { name: "Rosa", email: "rosa@example.com", password: "carrot-cake-2027" };
  const admin = await adminApi();
  await createUser(admin, rosa);
  const shakshuka = await createRecipe(admin, { title: "Held shakshuka", visibility: "public" });
  await admin.dispose();
  const api = await signedInApi(rosa.email, rosa.password);
  for (let index = 10; index < 30; index += 1) await createRecipe(api, { title: `Held soup ${index}` });
  expect((await api.put(`/api/v1/recipes/${shakshuka}/save`)).ok(), "save the shakshuka").toBe(true);
  const categories: { id: string; name: string }[] = (await (await api.get("/api/v1/categories")).json());
  const dinner = categories.find(({ name }) => name === "Dinner")!;
  await createRecipe(api, { title: "Held stew", categoryIds: [dinner.id] });
  const dinners = async () => {
    const { recipes }: { recipes: { title: string; categoryIds: string[] }[] } = await (await api.get("/api/v1/library")).json();
    return recipes.filter(({ categoryIds }) => categoryIds.includes(dinner.id)).map(({ title }) => title).sort();
  };

  await signInThroughUi(page, rosa.email, rosa.password);
  const { pathname } = new URL(page.url());

  await test.step("a finger that scrolls selects nothing, one that holds still selects the recipe and opens nothing", async () => {
    await touchScroll(page, row(page, "Held soup 27"), -120);
    await expect(searchField(page)).toHaveCount(1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await longPress(page, row(page, "Held soup 29"));
    await expect(count(page, 1)).toBeVisible();
    await expect(box(page, "Held soup 29")).toBeChecked();
    expect(new URL(page.url()).pathname).toBe(pathname);
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeHidden();
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
  });

  await test.step("a tap selects and deselects, and the back button ends it", async () => {
    await page.getByText("Held stew").tap();
    await expect(count(page, 2)).toBeVisible();
    await page.getByText("Held soup 29").tap();
    await expect(count(page, 1)).toBeVisible();
    await page.goBack();
    await expect(searchField(page)).toBeVisible();
    await expect(row(page, "Held stew")).toBeVisible();
  });

  await test.step("a reload goes on with nothing selected, and still ends where it began", async () => {
    await longPress(page, row(page, "Held stew"));
    await expect(count(page, 1)).toBeVisible();
    await page.reload();
    await expect(count(page, 0)).toBeVisible();
    await page.getByRole("button", { name: "Stop selecting" }).tap();
    await expect(searchField(page)).toBeVisible();
    await row(page, "Held stew").tap();
    await expect(page.getByRole("heading", { level: 1, name: "Held stew" })).toBeVisible();
    await page.goBack();
    await expect(searchField(page)).toBeVisible();
  });

  await test.step("categories for one's own recipes, and undo leaves the one that had it", async () => {
    await longPress(page, row(page, "Held stew"));
    await page.getByText("Held soup 29").tap();
    await searchForShakshuka(page);
    await page.getByRole("button", { name: "Categories" }).tap();
    const sheet = page.getByRole("dialog", { name: "Categories" });
    await expect(sheet.getByText("For your 2 own recipes")).toBeVisible();
    await expect(sheet.getByText("1 of 2")).toBeVisible();
    await sheet.getByText("Dinner", { exact: true }).tap();
    await sheet.getByRole("button", { name: "Apply" }).tap();
    await expect(page.getByText("Categories of 2 recipes changed")).toBeVisible();
    await expect(searchField(page)).toBeVisible();
    expect(await dinners()).toEqual(["Held soup 29", "Held stew"]);
    await page.getByRole("button", { name: "Undo" }).tap();
    await expect.poll(dinners).toEqual(["Held stew"]);
  });

  await test.step("a new collection with a recipe of someone else in it", async () => {
    await longPress(page, row(page, "Held stew"));
    await searchForShakshuka(page);
    await page.getByRole("button", { name: "Collections" }).tap();
    const sheet = page.getByRole("dialog", { name: "Collections" });
    await sheet.getByRole("button", { name: "New collection" }).tap();
    await sheet.getByRole("textbox").fill("Held together");
    await sheet.getByRole("button", { name: "Create" }).tap();
    await sheet.getByRole("button", { name: "Apply" }).tap();
    await expect(page.getByText("Collections of 2 recipes changed")).toBeVisible();
    const { items }: { items: { name: string; recipeIds: string[] }[] } = await (await api.get("/api/v1/collections/contents")).json();
    expect(items.map(({ name, recipeIds }) => [name, recipeIds.length])).toEqual([["Held together", 2]]);
  });

  await test.step("deleting asks, says what becomes of the others' recipe, and does it", async () => {
    await longPress(page, row(page, "Held soup 29"));
    await page.getByText("Held soup 28").tap();
    await searchForShakshuka(page);
    await page.getByRole("button", { name: "More" }).tap();
    await page.getByRole("option", { name: "Delete" }).tap();
    const dialog = page.getByRole("alertdialog", { name: "Delete 2 recipes?" });
    await expect(dialog.getByText(/“Held shakshuka” is by Ada and only leaves your saved recipes/)).toBeVisible();
    await dialog.getByRole("button", { name: "Delete" }).tap();
    await expect(page.getByText("2 recipes deleted")).toBeVisible();
    await expect(page.getByRole("link", { name: /Held (soup 2[89]|shakshuka)/ })).toHaveCount(0);
    expect((await api.get(`/api/v1/recipes/${shakshuka}`)).ok()).toBe(true);
  });
  await api.dispose();
});

/** Selects the saved recipe, with the filter that shows only saved ones, and goes back to all */
async function searchForShakshuka(page: Page): Promise<void> {
  const filters = page.getByRole("radiogroup");
  await filters.getByText("Saved", { exact: true }).tap();
  await page.getByText("Held shakshuka").tap();
  await filters.getByText("All", { exact: true }).tap();
}

test("select recipes with the keyboard alone @desktop", async ({ page }, { project }) => {
  test.setTimeout(60_000);
  const nils = { name: "Nils", email: `nils-${project.name}@example.com`, password: "onion-tart-2027" };
  const admin = await adminApi();
  await createUser(admin, nils);
  await admin.dispose();
  const api = await signedInApi(nils.email, nils.password);
  for (const title of ["Keyed bread", "Keyed soup"]) await createRecipe(api, { title });
  await signInThroughUi(page, nils.email, nils.password);

  const start = page.getByRole("button", { name: "Select recipes" });
  await start.focus();
  await page.keyboard.press("Enter");
  await expect(count(page, 0)).toBeVisible();
  await expect(page.getByRole("button", { name: "Stop selecting" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Collections" })).toBeDisabled();

  await box(page, "Keyed bread").focus();
  await page.keyboard.press("Space");
  await expect(count(page, 1)).toBeVisible();

  await test.step("Escape closes an open sheet first, and gives the focus back", async () => {
    const more = page.getByRole("button", { name: "More" });
    await more.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("option", { name: "Export as JSON" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(more).toBeFocused();
    await expect(count(page, 1)).toBeVisible();
  });

  await test.step("both go on the shopping list, and the focus is back on the button", async () => {
    await page.getByRole("button", { name: "Select all" }).press("Enter");
    await expect(count(page, 2)).toBeVisible();
    await page.getByRole("button", { name: "More" }).press("Enter");
    await page.getByRole("option", { name: "Add to shopping list" }).press("Enter");
    await expect(page.getByText("2 recipes are on the shopping list")).toBeVisible();
    await expect(start).toBeFocused();
    const list: { recipes: { recipeTitle: string }[] } = await (await api.get("/api/v1/shopping-list")).json();
    expect(list.recipes.map(({ recipeTitle }) => recipeTitle).sort()).toEqual(["Keyed bread", "Keyed soup"]);
  });

  await test.step("Escape ends it", async () => {
    await page.keyboard.press("Enter");
    await expect(count(page, 0)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(searchField(page)).toBeVisible();
    await expect(start).toBeFocused();
  });
  await api.dispose();
});
