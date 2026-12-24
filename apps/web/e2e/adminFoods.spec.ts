import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { signInThroughUi } from "./support/ui";

interface RecipeWithFoods {
  ingredientCategories: { ingredients: { id: string; name: string }[] }[];
  ingredientFoods: Record<string, { id: string; image: string | null }>;
}

/** Letters only (digits count as amounts in ingredient names), different on each run so a retry starts unmatched again */
const runLetters = () => [...Date.now().toString(26)].map((digit) => String.fromCharCode(97 + Number.parseInt(digit, 26))).join("");

// Builds on the instance and the administrator the setup project makes
test("the admin links an ingredient name that matches no food", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Runs on the phone only");
  test.setTimeout(120_000);

  const name = `Zzyzx paste ${runLetters()}`;
  const api = await adminApi();
  const recipeId = await createRecipe(api, { title: "Zzyzx curry", visibility: "public", ingredients: [{ name, amount: 2, unit: "tbsp" }] });
  const linkedFood = async () => {
    const recipe = (await (await api.get(`/api/v1/recipes/${recipeId}`)).json()) as RecipeWithFoods;
    const ingredient = recipe.ingredientCategories[0]?.ingredients[0];
    return ingredient ? recipe.ingredientFoods[ingredient.id] : undefined;
  };
  expect(await linkedFood()).toBeUndefined();

  await signInThroughUi(page, admin.email, admin.password);

  await test.step("the admin overview leads to the foods and to the names that match none", async () => {
    await page.goto("/admin");
    await page.getByRole("option", { name: /^Foods/ }).click();
    await expect(page).toHaveURL(/\/admin\/foods$/);
    await page.getByRole("option", { name: /Not matched yet/ }).click();
    await expect(page).toHaveURL(/\/admin\/foods\/unmatched$/);
    await expect(page.getByText("Recipe titles are never shown.", { exact: false })).toBeVisible();
  });

  await test.step("choosing a food makes the name one of its spellings", async () => {
    await page.getByRole("button", { name: new RegExp(name, "i") }).click();
    await page.getByRole("button", { name: "Choose food…" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("searchbox", { name: "Search foods" }).fill("curry");
    await sheet.getByRole("option", { name: /Green curry paste/ }).click();
    await expect(page.getByText(`is now a spelling of Green curry paste`)).toBeVisible();
    await expect(page.getByRole("button", { name: new RegExp(name, "i") })).toHaveCount(0);
  });

  await test.step("the recipe's ingredient now links to that food and its picture", async () => {
    await expect.poll(linkedFood).toMatchObject({ id: "green-curry-paste", image: "Thai Green Curry Paste" });
  });

  await test.step("the food page shows the new spelling", async () => {
    await page.goto("/admin/foods?q=curry");
    await page.getByRole("option", { name: /Green curry paste/ }).click();
    await expect(page).toHaveURL(/\/admin\/foods\/green-curry-paste$/);
    await expect(page.getByText("Built-in food. Your changes are kept as this server's version.")).toBeVisible();
    await page.getByRole("option", { name: /^English/ }).click();
    const sheet = page.getByRole("dialog", { name: "English" });
    await expect(sheet.getByText(name, { exact: false })).toBeVisible();
    await sheet.getByRole("button", { name: "Cancel" }).click();
    await expect(sheet).toHaveCount(0);
  });

  await test.step("a new food needs a name in one language, and is translated later in the sheet of another", async () => {
    const own = `Yyzzy ${runLetters()}`;
    await page.goto("/admin/foods/new");
    await page.getByRole("textbox", { name: "Name in English" }).fill(own);
    await expect(page.getByRole("option", { name: /^German/ })).toContainText("Not translated");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page).toHaveURL(/\/admin\/foods$/);

    await page.goto(`/admin/foods?q=${encodeURIComponent(own)}`);
    await page.getByRole("option", { name: new RegExp(own) }).click();
    await page.getByRole("option", { name: /^German/ }).click();
    const sheet = page.getByRole("dialog", { name: "German" });
    // The name of the built-in onion: the server refuses it, and the page leads back to the language
    await sheet.getByRole("textbox", { name: "Name" }).fill("Zwiebel");
    await sheet.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(sheet.getByText("Another food already has the name \"Zwiebel\"")).toBeVisible();
    await sheet.getByRole("textbox", { name: "Name" }).fill(`${own} auf Deutsch`);
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("option", { name: /^German/ })).toContainText(`${own} auf Deutsch`);
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page).toHaveURL(/\/admin\/foods\?/);
  });
});
