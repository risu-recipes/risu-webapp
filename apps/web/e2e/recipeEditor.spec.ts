import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi } from "./support/api";
import { solidPng } from "./support/png";
import { dragHandleTo, signInThroughUi } from "./support/ui";

const png = { name: "picture.png", mimeType: "image/png", buffer: solidPng() };

interface ApiRecipe {
  title: string;
  visibility: string;
  hasCover: boolean;
  stepPictureIds: string[];
  stepCategories: { steps: { id: string; text: string; timer?: unknown }[] }[];
}

// Builds on the instance and the administrator the flow spec sets up
test("write a recipe, edit it, change it as JSON and cook it", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  test.setTimeout(120_000);

  const api = await adminApi();
  const recipeIds: string[] = [];
  let original = "";
  const stored = async (id: string) => (await (await api.get(`/api/v1/recipes/${id}`)).json()) as ApiRecipe;
  const recipeId = () => new URL(page.url()).pathname.split("/")[2];

  /** The editor of the recipe, from the page that shows it */
  const openEditor = async (id: string) => {
    await page.goto(`/recipe/${id}`);
    await page.getByRole("button", { name: "Edit recipe" }).click();
    await expect(page.getByRole("heading", { name: "Edit recipe" })).toBeVisible();
  };

  await signInThroughUi(page, admin.email, admin.password);

  await test.step("the add button opens the editor right away", async () => {
    await page.getByRole("link", { name: "Add recipe" }).click();
    await expect(page).toHaveURL(/\/add-recipe$/);
    await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
  });

  await test.step("saving without a title says what is missing", async () => {
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page.getByText("Check the recipe before saving")).toBeVisible();
    await expect(page).toHaveURL(/\/add-recipe$/);
  });

  await test.step("a recipe with a cover, two steps and a picture on the first step", async () => {
    await page.getByLabel("Title").fill("Editor e2e");
    await page.getByLabel("Ingredient", { exact: true }).first().fill("Rice");
    await page.getByLabel("Amount", { exact: true }).first().fill("1,5");
    await page.getByRole("button", { name: "Add step", exact: true }).click();
    await page.getByRole("button", { name: "Add step", exact: true }).click();
    await page.getByPlaceholder("Describe this step").nth(0).fill("Rinse the rice.");
    await page.getByPlaceholder("Describe this step").nth(1).fill("Cook the rice.");
    await page.locator("input[type=file]").first().setInputFiles(png);
    await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible();
    await page.locator("input[type=file]").nth(1).setInputFiles(png);
    await expect(page.getByRole("img", { name: "Picture of step 1" })).toBeVisible();
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect(page.getByRole("heading", { name: "Editor e2e" })).toBeVisible();
    recipeIds.push(recipeId());
    const saved = await stored(recipeIds[0]);
    expect(saved).toMatchObject({ hasCover: true, visibility: "private" });
    expect(saved.stepPictureIds).toHaveLength(1);
  });

  await test.step("moving a step down takes its picture along; the visibility changes", async () => {
    await openEditor(recipeIds[0]);
    await page.getByRole("button", { name: "Row options" }).nth(3).click();
    await page.getByRole("menuitem", { name: "Move down" }).click();
    await expect(page.getByRole("img", { name: "Picture of step 2" })).toBeVisible();
    await page.getByRole("radio", { name: "Household" }).click();
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect.poll(async () => (await stored(recipeIds[0])).visibility).toBe("household");
    const saved = await stored(recipeIds[0]);
    const [first, second] = saved.stepCategories[0].steps;
    expect([first.text, second.text]).toEqual(["Cook the rice.", "Rinse the rice."]);
    expect(saved.stepPictureIds).toEqual([second.id]);
  });

  await test.step("a step is dragged by its handle and the order is saved", async () => {
    await openEditor(recipeIds[0]);
    await dragHandleTo(page, page.getByRole("button", { name: "Drag to reorder Step 2", exact: true }), page.getByRole("textbox", { name: "Step 1", exact: true }));
    await expect(page.getByRole("textbox", { name: "Step 1", exact: true })).toHaveValue("Rinse the rice.");
    await dragHandleTo(page, page.getByRole("button", { name: "Drag to reorder Step 2", exact: true }), page.getByRole("textbox", { name: "Step 1", exact: true }));
    await expect(page.getByRole("textbox", { name: "Step 1", exact: true })).toHaveValue("Cook the rice.");
    await dragHandleTo(page, page.getByRole("button", { name: "Drag to reorder Step 2", exact: true }), page.getByRole("textbox", { name: "Step 1", exact: true }));
    await expect(page.getByRole("textbox", { name: "Step 1", exact: true })).toHaveValue("Rinse the rice.");
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect.poll(async () => (await stored(recipeIds[0])).stepCategories[0].steps.map((step: { text: string }) => step.text)).toEqual(["Rinse the rice.", "Cook the rice."]);
    // The next steps start from the order they were written in
    await openEditor(recipeIds[0]);
    await dragHandleTo(page, page.getByRole("button", { name: "Drag to reorder Step 2", exact: true }), page.getByRole("textbox", { name: "Step 1", exact: true }));
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect.poll(async () => (await stored(recipeIds[0])).stepCategories[0].steps.map((step: { text: string }) => step.text)).toEqual(["Cook the rice.", "Rinse the rice."]);
  });

  await test.step("browser back from the JSON view returns to the form with its changes, and Preview leaves no entry behind", async () => {
    await openEditor(recipeIds[0]);
    const title = page.getByLabel("Title");
    const savedTitle = await title.inputValue();
    await title.fill(`${savedTitle} changed`);
    await page.getByRole("button", { name: "Import" }).click();
    await expect(page.getByText("Or from an AI chat")).toBeVisible();
    await page.goBack();
    // Back is one step inside the editor: the form is shown again with the change, and nothing asked about leaving
    await expect(page.getByRole("heading", { name: "Edit recipe" })).toBeVisible();
    await expect(page.getByText("Or from an AI chat")).toHaveCount(0);
    await expect(title).toHaveValue(`${savedTitle} changed`);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await title.fill(savedTitle);
    // Preview takes the JSON into the form and pops the JSON view's entry: back now leaves the editor, not reopens the view
    await page.getByRole("button", { name: "Import" }).click();
    await page.getByRole("button", { name: "Preview recipe" }).click();
    await expect(page.getByRole("heading", { name: "Edit recipe" })).toBeVisible();
    await expect(page.getByText("Or from an AI chat")).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/recipe/${recipeIds[0]}$`));
    await expect(page.getByRole("button", { name: "Edit recipe" })).toBeVisible();
  });

  await test.step("a mistake in the JSON stays in the JSON view with its line", async () => {
    await openEditor(recipeIds[0]);
    await page.getByRole("button", { name: "Import" }).click();
    await expect(page.getByText("Or from an AI chat")).toBeVisible();
    original = await page.getByLabel("Or paste recipe JSON").inputValue();
    await page.getByLabel("Or paste recipe JSON").fill("{\n  \"title\": \"Broken\"\n  \"prepTime\": 15\n}");
    await page.getByRole("button", { name: "Preview recipe" }).click();
    await expect(page.getByText(/^Line 3: this is not valid JSON/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Preview recipe" })).toBeVisible();
  });

  await test.step("a changed title in the JSON is applied to the form and saved", async () => {
    const json = JSON.parse(original);
    json.title = "Editor e2e JSON";
    await page.getByLabel("Or paste recipe JSON").fill(JSON.stringify(json, null, 2));
    await page.getByRole("button", { name: "Preview recipe" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("Editor e2e JSON");
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect.poll(async () => (await stored(recipeIds[0])).title).toBe("Editor e2e JSON");
    expect((await stored(recipeIds[0])).stepPictureIds).toHaveLength(1);
  });

  await test.step("a step gets a time of its own, which cooking mode offers", async () => {
    await openEditor(recipeIds[0]);
    await expect(page.getByText("Times in a step become a timer in cooking mode. Tap one to change it.")).toBeVisible();
    await page.getByRole("button", { name: "Add timer" }).first().click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("heading", { name: "Timer for step 1" })).toBeVisible();
    await sheet.getByRole("textbox", { name: "From, minutes" }).fill("12");
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: "Own timer 12 min, change" })).toBeVisible();
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect.poll(async () => (await stored(recipeIds[0])).stepCategories[0].steps[0].timer).toEqual({ seconds: 720 });
    await page.getByRole("button", { name: "Start cooking" }).click();
    await expect(page.getByRole("button", { name: /Start a 12 min timer/ })).toContainText("12:00");
    // An own time is not in the text, so nothing in it is underlined
    await expect(page.locator(".timer-mention")).toHaveCount(0);
    await page.getByRole("button", { name: "Leave cooking mode" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+\?tab=steps$/);
  });

  await test.step("cook mode walks the steps to the done screen and logs it", async () => {
    await page.goto(`/recipe/${recipeIds[0]}`);
    await expect(page.getByText("Not cooked yet")).toBeVisible();
    await page.getByRole("button", { name: "Start cooking" }).click();
    await expect(page.getByText("Step 1 of 2")).toBeVisible();
    // The step count stays centred between the close button and the menu
    await expect(page.getByRole("button", { name: "More" })).toBeVisible();
    const header = (await page.locator("header").filter({ hasText: "Step 1 of 2" }).boundingBox())!;
    const count = (await page.getByText("Step 1 of 2").boundingBox())!;
    expect(Math.abs(count.x + count.width / 2 - (header.x + header.width / 2))).toBeLessThanOrEqual(1);
    await expect(page.getByRole("heading", { name: "Cook the rice." })).toBeVisible();
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(page.getByText("Step 2 of 2")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Rinse the rice." })).toBeVisible();
    await expect(page.locator("img[src*='/steps/']")).toBeVisible();
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByRole("heading", { name: "Last step done" })).toBeVisible();
    // The done page is one more page of the steps: Previous goes back to the last step
    await page.getByRole("button", { name: "Previous step" }).click();
    await expect(page.getByRole("heading", { name: "Rinse the rice." })).toBeVisible();
    await expect(page.getByText("Step 2 of 2")).toBeVisible();
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByRole("heading", { name: "Last step done" })).toBeVisible();
    await page.getByRole("button", { name: "Cooked it" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+\?tab=steps$/);
    await expect(page.getByText("Cooked 1×")).toBeVisible();
  });

  await test.step("clean up", async () => {
    // The recipe specs count the recipes on the instance
    for (const id of recipeIds) await api.delete(`/api/v1/recipes/${id}`);
    await api.dispose();
  });
});

/** Leaving the editor with changes asks first */
test("closing the editor with unsaved changes asks before discarding them", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  await signInThroughUi(page, admin.email, admin.password);
  await openAdd(page);
  await page.getByLabel("Title").fill("Never saved");
  // The back gesture asks too, and keeping the changes stays in the editor
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Discard your changes?" })).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(/add-recipe/);
  await expect(page.getByLabel("Title")).toHaveValue("Never saved");
  await page.getByRole("button", { name: "Close without saving" }).click();
  await expect(page.getByRole("heading", { name: "Discard your changes?" })).toBeVisible();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page).not.toHaveURL(/add-recipe/);
});

async function openAdd(page: Page) {
  await page.getByRole("link", { name: "Add recipe" }).click();
  await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
}

test("the unit field of an ingredient shows a whole unit word on small phones", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  const api = await adminApi();
  const response = await api.post("/api/v1/recipes", {
    data: {
      title: "Tablespoon fit",
      language: "en",
      visibility: "private",
      categoryIds: [],
      amountsTo: { amount: 4, unit: "servings" },
      ingredientCategories: [{ name: "", ingredients: [{ name: "Maple syrup", amount: 2, unit: "tablespoon" }] }],
      stepCategories: [{ name: "", steps: [{ text: "Mix." }] }],
    },
  });
  const id = (await response.json()).id as string;
  await api.dispose();
  await signInThroughUi(page, admin.email, admin.password);
  for (const width of [360, 430]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/edit/${id}`);
    const unit = page.getByLabel("Unit", { exact: true }).first();
    const name = page.getByLabel("Ingredient", { exact: true }).first();
    await expect(unit).toHaveValue("tablespoon");
    // "tablespoon" with the list arrow needs about 110px
    expect((await unit.boundingBox())!.width).toBeGreaterThanOrEqual(110);
    // The name keeps its own row, above the amount and unit
    const [unitBox, nameBox] = [await unit.boundingBox(), await name.boundingBox()];
    expect(nameBox!.y + nameBox!.height).toBeLessThanOrEqual(unitBox!.y);
  }
});

test("the unit field lists the units on focus, filters while typing and keeps free text", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/add-recipe");
  await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
  const unit = page.getByLabel("Unit", { exact: true }).first();
  // No arrow button next to the field; the list opens when it gets focus
  await expect(page.getByRole("button", { name: "Show suggestions" })).toHaveCount(0);
  await unit.click();
  await expect(page.getByRole("listbox")).toBeVisible();
  const all = await page.getByRole("option").count();
  await unit.fill("G");
  await expect(page.getByRole("option").first()).toContainText(/g/i);
  expect(await page.getByRole("option").count()).toBeLessThan(all);
  // A tap: the list closes on scrolling, so the option is hit where it is instead of being scrolled to
  const box = (await page.getByRole("option").first().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole("listbox")).toBeHidden();
  const picked = await unit.inputValue();
  expect(picked.toLowerCase()).toContain("g");
  await unit.fill("knob of");
  await page.keyboard.press("Tab");
  await expect(unit).toHaveValue("knob of");
});

test("the JSON import view has a way back to the form and out of the editor", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/add-recipe");
  await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
  await page.getByLabel("Title").fill("Kept in the form");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Import recipe" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Close without saving" })).toHaveCount(0);
  await page.getByLabel("Or paste recipe JSON").fill("{ \"title\": \"Dropped\" }");
  await page.getByRole("button", { name: "Back to the form" }).click();
  await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Kept in the form");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Kept in the form");

  // Opened as the import page, both leave the editor, and ask first when JSON was pasted
  await page.goto("/add-recipe?import");
  await page.getByLabel("Or paste recipe JSON").fill("{ \"title\": \"Pasted\" }");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Discard your changes?" })).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await page.getByRole("button", { name: "Back to the form" }).click();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page).not.toHaveURL(/add-recipe/);
});

test("an ingredient links to a food: a picked suggestion, its picture, and another food from the sheet", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  const api = await adminApi();
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/add-recipe");
  await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
  await page.getByLabel("Title").fill("Foods e2e");
  const name = page.getByRole("combobox", { name: "Ingredient", exact: true });
  const picture = page.locator(".food-picture").first();
  await expect(picture).toHaveAttribute("data-link", "unlinked");

  // In the middle of the screen, so the list opens without scrolling (which closes it)
  await name.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await name.click();
  await expect(page.getByRole("option")).toHaveCount(0);
  await name.pressSequentially("red oni");
  // A tap: the list closes on scrolling, so the option is hit where it is instead of being scrolled to, once the list
  // has its place on the screen (it stays transparent until then)
  const option = page.getByRole("option", { name: /Red onion/ });
  await expect(option).toBeVisible();
  await expect(page.locator(".combo-box__popover")).not.toHaveCSS("opacity", "0");
  const box = (await option.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(name).toHaveValue("Red onion");
  await expect(page.getByRole("option")).toHaveCount(0);
  await expect(picture).toHaveAttribute("data-link", "matched");
  await expect(picture).toHaveAccessibleName("Food: Red onion");

  await picture.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Food for this ingredient")).toBeVisible();
  await expect(sheet.getByRole("option", { name: /^Red onion/ })).toContainText("Matched automatically");
  await sheet.getByRole("searchbox", { name: "Search foods" }).fill("shall");
  await sheet.getByRole("option", { name: /^Shallot/ }).click();
  await expect(sheet).toBeHidden();
  await expect(picture).toHaveAttribute("data-link", "chosen");
  await expect(picture).toHaveAccessibleName("Food: Shallot");
  await expect(name).toHaveValue("Red onion");

  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
  const id = new URL(page.url()).pathname.split("/")[2];
  const saved = (await (await api.get(`/api/v1/recipes/${id}`)).json()) as { ingredientCategories: { ingredients: { id: string; food?: string }[] }[]; ingredientFoods: Record<string, { id: string; chosen: boolean }> };
  const ingredient = saved.ingredientCategories[0].ingredients[0];
  expect(ingredient.food).toBe("shallot");
  expect(saved.ingredientFoods[ingredient.id]).toMatchObject({ id: "shallot", chosen: true });
  await api.delete(`/api/v1/recipes/${id}`);
});
