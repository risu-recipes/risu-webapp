import { expect, test } from "@playwright/test";
import { adminApi, createUser, signedInApi } from "./support/api";
import { startRecipeSource } from "./support/recipeSource";
import { signInThroughUi } from "./support/ui";

const mara = { name: "Mara", email: "mara@example.com", password: "fennel-paella-2027" };

/** Like most recipes of TheMealDB: no times and no servings */
const paella = {
  id: "paella",
  title: "Harbour paella",
  language: "en",
  ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Rice", amount: 300, unit: "g" }] }],
  stepCategories: [{ name: "", steps: [{ id: "s1", text: "Cook the rice." }] }],
  url: "/paella",
  picture: "paella.png",
};

test("plan a recipe from Discover, shop for it, cook it, and keep it when its source is gone", async ({ page }) => {
  test.setTimeout(120_000);
  const source = await startRecipeSource("Harbour Kitchen", [paella]);
  const admin = await adminApi();
  await createUser(admin, mara);
  const added = await admin.post("/api/v1/admin/sources", { data: { kind: "address", address: source.address } });
  expect(added.ok()).toBe(true);
  const { key } = (await added.json()) as { key: string };
  const maraApi = await signedInApi(mara.email, mara.password);
  const { rules } = (await (await maraApi.get("/api/v1/meal-plan/rules")).json()) as { rules: { id: string }[] };
  for (const rule of rules) await maraApi.delete(`/api/v1/meal-plan/rules/${rule.id}`);
  await signInThroughUi(page, mara.email, mara.password);
  const today = page.locator(".plan-day[data-today=true]");
  const sheet = page.getByRole("dialog");

  await test.step("a rule finds recipes only once Discover is switched on, as nothing is saved", async () => {
    await page.goto("/meal-plan/rules/new");
    await expect(page.getByText("0 recipes match")).toBeVisible();
    await page.getByText("Recipes from Discover").click();
    await expect(page.getByText(/^[1-9]\d* recipes? match(es)?$/)).toBeVisible();
  });

  await test.step("the search of the plan finds it, with the name of its source", async () => {
    await page.goto("/meal-plan");
    await today.getByRole("button", { name: /Add recipe for Dinner/ }).click();
    await sheet.getByRole("searchbox", { name: "Search recipes" }).fill("harbour");
    const found = sheet.getByRole("list", { name: "From Discover" }).getByRole("button", { name: /Harbour paella/ });
    await expect(found).toContainText("Harbour Kitchen");
    await found.click();
    await expect(today.getByRole("button", { name: /Harbour paella/ })).toBeVisible();
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("img")].some((img) => img.src.includes("/meal-plan/recipes/") && img.naturalWidth > 0))).toBe(true);
  });

  await test.step("the slot says that it is not saved, and takes its amounts twice", async () => {
    await today.getByRole("button", { name: /^Harbour paella/ }).click();
    await expect(sheet.getByText("not saved")).toBeVisible();
    await sheet.getByRole("textbox", { name: "Amount" }).fill("2");
    await sheet.getByRole("textbox", { name: "Note" }).click();
    await sheet.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /shopping list|Add to list/ }).first().click();
    await expect(sheet.getByRole("textbox", { name: "Amount of Harbour paella" })).toHaveValue("2");
    await sheet.getByRole("button", { name: "Add to list" }).click();
    await sheet.getByRole("link", { name: "Open shopping list" }).click();
    await expect(page.getByText("600 g")).toBeVisible();
  });

  await test.step("it opens from the plan and is still there when its source is gone", async () => {
    expect((await admin.delete(`/api/v1/admin/sources/${key}`)).ok()).toBe(true);
    source.close();
    await page.goto("/meal-plan");
    await today.getByRole("link", { name: "Open Harbour paella" }).click();
    await expect(page.getByRole("heading", { name: "Harbour paella" })).toBeVisible();
    await expect(page.getByText(/no longer in Discover/)).toBeVisible();
  });

  await test.step("after cooking it, it counts as cooked and a copy can be saved", async () => {
    await page.getByRole("button", { name: "Start cooking" }).click();
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByText("Liked it? It is not in your recipes yet.")).toBeVisible();
    await page.getByRole("button", { name: "Save a copy" }).click();
    await expect(page.getByRole("button", { name: "Open your copy" })).toBeVisible();
    await page.getByRole("button", { name: "Cooked it" }).click();
    await expect(page.getByText("Marked as cooked")).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Harbour paella/ })).toBeVisible();
  });

  await admin.dispose();
  await maraApi.dispose();
});
