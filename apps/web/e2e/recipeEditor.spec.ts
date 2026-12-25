import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { solidPng } from "./support/png";
import { dragHandleTo, expectApart, signInThroughUi, swipeSheetDown } from "./support/ui";

const png = { name: "picture.png", mimeType: "image/png", buffer: solidPng() };

interface ApiRecipe {
  title: string;
  visibility: string;
  hasCover: boolean;
  stepPictureIds: string[];
  stepCategories: { steps: { id: string; text: string; timer?: unknown }[] }[];
}

/** The import opens from the editor's header */
async function openImport(page: Page) {
  await page.getByRole("button", { name: "Import recipe" }).click();
  await expect(page.getByRole("heading", { name: "Import recipe" })).toBeVisible();
}

async function openJson(page: Page) {
  await openImport(page);
  await page.getByRole("option", { name: "Edit as JSON" }).click();
  await expect(page.getByRole("heading", { name: "Edit as JSON" })).toBeVisible();
}

async function chooseInMenu(page: Page, row: string, entry: string) {
  await page.getByRole("button", { name: `Options for ${row}`, exact: true }).click();
  await page.getByRole("option", { name: entry }).click();
}

// Builds on the instance and the administrator the flow spec sets up
test("write a recipe, edit it, change it as JSON and cook it", async ({ page }) => {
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
    await expect(page.getByRole("button", { name: "Change photo" })).toBeVisible();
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

  await test.step("dragging the cover chooses the part that shows, on the page and in lists", async () => {
    await openEditor(recipeIds[0]);
    await page.getByRole("button", { name: "Adjust picture" }).click();
    const frame = page.getByRole("slider", { name: "Drag the picture" });
    const picture = frame.locator("img");
    await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    const box = (await frame.boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    // Farther than the picture goes: it stops at its lower edge
    await page.mouse.move(x, y - 600, { steps: 5 });
    await page.mouse.up();
    await expect(picture).toHaveCSS("object-position", "50% 100%");
    await page.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect(page.getByRole("img", { name: "Editor e2e" })).toHaveCSS("object-position", "50% 100%");
    expect(await stored(recipeIds[0])).toMatchObject({ hasCover: true, coverPosition: { x: 50, y: 100 } });
    await page.goto("/");
    await expect(page.locator(`img[src*="/recipes/${recipeIds[0]}/cover"]`)).toHaveCSS("object-position", "50% 100%");
  });

  await test.step("moving a step down takes its picture along; the visibility changes", async () => {
    await openEditor(recipeIds[0]);
    await chooseInMenu(page, "Step 1", "Move down");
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

  await test.step("browser back from the import returns to the form with its changes, and Preview leaves no entry behind", async () => {
    await openEditor(recipeIds[0]);
    const title = page.getByLabel("Title");
    const savedTitle = await title.inputValue();
    await title.fill(`${savedTitle} changed`);
    await openImport(page);
    await expect(page.getByText("Use an AI chat")).toBeVisible();
    await page.goBack();
    // Back is one step inside the editor: the form is shown again with the change, and nothing asked about leaving
    await expect(page.getByRole("heading", { name: "Edit recipe" })).toBeVisible();
    await expect(page.getByText("Use an AI chat")).toHaveCount(0);
    await expect(title).toHaveValue(`${savedTitle} changed`);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await title.fill(savedTitle);
    // Preview takes the JSON into the form and pops the import's entry: back now leaves the editor, not reopens the view
    await openJson(page);
    await page.getByRole("button", { name: "Preview recipe" }).click();
    await expect(page.getByRole("heading", { name: "Edit recipe" })).toBeVisible();
    await expect(page.getByText("Use an AI chat")).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/recipe/${recipeIds[0]}$`));
    await expect(page.getByRole("button", { name: "Edit recipe" })).toBeVisible();
    await expectApart(page.getByRole("button", { name: "Edit recipe" }), page.getByRole("button", { name: "More", exact: true }));
  });

  await test.step("a mistake in the JSON stays in the JSON view with its line", async () => {
    await openEditor(recipeIds[0]);
    await openJson(page);
    original = await page.getByLabel("Recipe JSON").inputValue();
    await page.getByLabel("Recipe JSON").fill("{\n  \"title\": \"Broken\"\n  \"prepTime\": 15\n}");
    await page.getByRole("button", { name: "Preview recipe" }).click();
    await expect(page.getByText(/^Line 3: this is not valid JSON/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Preview recipe" })).toBeVisible();
  });

  await test.step("a changed title in the JSON is applied to the form and saved", async () => {
    const json = JSON.parse(original);
    json.title = "Editor e2e JSON";
    await page.getByLabel("Recipe JSON").fill(JSON.stringify(json, null, 2));
    await page.getByRole("button", { name: "Preview recipe" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("Editor e2e JSON");
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect.poll(async () => (await stored(recipeIds[0])).title).toBe("Editor e2e JSON");
    expect((await stored(recipeIds[0])).stepPictureIds).toHaveLength(1);
  });

  await test.step("a step gets a time of its own, which cooking mode offers", async () => {
    await openEditor(recipeIds[0]);
    await chooseInMenu(page, "Step 1", "Add timer");
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("heading", { name: "Timer for step 1" })).toBeVisible();
    await sheet.getByRole("textbox", { name: "From, minutes" }).fill("12");
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: "Own timer 12 min, change" })).toBeVisible();
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect.poll(async () => (await stored(recipeIds[0])).stepCategories[0].steps[0].timer).toEqual({ seconds: 720 });
    await page.getByRole("button", { name: "Start cooking" }).click();
    await expect(page.getByRole("button", { name: "Start 12 min timer" })).toBeVisible();
    // An own time is not in the text, so nothing in it is underlined
    await expect(page.locator(".timer-mention")).toHaveCount(0);
    await page.getByRole("button", { name: "Leave cooking mode" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+\?tab=steps$/);
  });

  await test.step("cook mode walks the steps to the done screen and logs it", async () => {
    await page.goto(`/recipe/${recipeIds[0]}`);
    await expect(page.getByRole("button", { name: "Start cooking" })).toBeVisible();
    await expect(page.getByText(/^Cooked \d/)).toHaveCount(0);
    await page.getByRole("button", { name: "Start cooking" }).click();
    await expect(page.getByText("Step 1 of 2", { exact: true })).toBeVisible();
    // The step count stays centred between the close button and the menu
    await expect(page.getByRole("button", { name: "More" })).toBeVisible();
    const header = (await page.locator("header").filter({ hasText: "Step 1 of 2" }).boundingBox())!;
    const count = (await page.getByText("Step 1 of 2", { exact: true }).boundingBox())!;
    expect(Math.abs(count.x + count.width / 2 - (header.x + header.width / 2))).toBeLessThanOrEqual(1);
    await expect(page.getByRole("heading", { name: "Cook the rice." })).toBeVisible();
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(page.getByText("Step 2 of 2", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Rinse the rice." })).toBeVisible();
    await expect(page.locator("img[src*='/steps/']")).toBeVisible();
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByRole("heading", { name: "Last step done" })).toBeVisible();
    // The done page is one more page of the steps: Previous goes back to the last step
    await page.getByRole("button", { name: "Previous step" }).click();
    await expect(page.getByRole("heading", { name: "Rinse the rice." })).toBeVisible();
    await expect(page.getByText("Step 2 of 2", { exact: true })).toBeVisible();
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
test("closing the editor with unsaved changes asks before discarding them", async ({ page }) => {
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

/** The server stores the recipe, but its answer never arrives */
test("saving again after a lost answer makes one recipe, with what was typed last", async ({ page }) => {
  const api = await adminApi();
  const stored = async () => ((await (await api.get("/api/v1/recipes?q=lost")).json()) as { items: { id: string; title: string; hasCover: boolean }[] }).items;
  await signInThroughUi(page, admin.email, admin.password);
  await openAdd(page);
  await page.getByLabel("Title").fill("Lost answer");
  await page.locator("input[type=file]").first().setInputFiles(png);
  await expect(page.getByRole("button", { name: "Change photo" })).toBeVisible();
  await page.route("**/api/v1/recipes", async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect.poll(async () => (await stored()).length).toBe(1);
  await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();

  await page.getByLabel("Title").fill("Lost answer, second try");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByRole("heading", { name: "Lost answer, second try" })).toBeVisible();
  const [recipe, ...others] = await stored();
  expect(others).toEqual([]);
  expect(recipe).toMatchObject({ title: "Lost answer, second try", hasCover: true });
  await api.delete(`/api/v1/recipes/${recipe.id}`);
});

/** A phone drops the page while another app is open; the draft it backed up is older than what was saved elsewhere since */
test("a draft restored over a version saved elsewhere meanwhile asks before it is saved", async ({ page, context }) => {
  const api = await adminApi();
  const id = await createRecipe(api, { title: "Restored draft e2e" });
  const stored = async () => (await (await api.get(`/api/v1/recipes/${id}`)).json()) as { description: string; ingredientCategories: { ingredients: { name: string }[] }[] };
  await signInThroughUi(page, admin.email, admin.password);

  await test.step("the draft is backed up when another app covers the page, and the page is dropped", async () => {
    await page.goto(`/edit/${id}`);
    await page.getByLabel("Description").fill("Typed on the phone");
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.close();
  });

  await test.step("the recipe gets an ingredient on another device", async () => {
    const recipe = await (await api.get(`/api/v1/recipes/${id}`)).json();
    recipe.ingredientCategories[0].ingredients.push({ name: "Sugar", amount: 50, unit: "g" });
    expect((await api.put(`/api/v1/recipes/${id}`, { data: recipe })).ok()).toBe(true);
  });

  const reopened = await context.newPage();
  await test.step("the editor loads the newer version and offers the draft", async () => {
    await reopened.goto(`/edit/${id}`);
    await expect(reopened.getByLabel("Description")).toHaveValue("");
    await reopened.getByRole("button", { name: "Restore recipe" }).click();
    const dialog = reopened.getByRole("dialog");
    await dialog.getByRole("button", { name: /Select a recipe to restore/ }).click();
    await reopened.getByRole("option", { name: /^Restored draft e2e/ }).click();
    await dialog.getByRole("button", { name: "Restore", exact: true }).click();
    await expect(reopened.getByLabel("Description")).toHaveValue("Typed on the phone");
  });

  await test.step("saving asks, and nothing is saved until the person chose", async () => {
    await reopened.getByRole("button", { name: "Save recipe" }).click();
    await expect(reopened.getByRole("heading", { name: "Changed somewhere else" })).toBeVisible();
    const kept = await stored();
    expect(kept.description).toBe("");
    expect(kept.ingredientCategories[0].ingredients.map((ingredient) => ingredient.name)).toEqual(["Flour", "Sugar"]);
  });

  await test.step("the newer version stays when the draft is dropped", async () => {
    await reopened.getByRole("button", { name: "Discard mine" }).click();
    await expect(reopened).toHaveURL(new RegExp(`/recipe/${id}$`));
    await expect(reopened.getByText("Sugar")).toBeVisible();
    expect((await stored()).description).toBe("");
  });
  await api.delete(`/api/v1/recipes/${id}`);
});

async function openAdd(page: Page) {
  await page.getByRole("link", { name: "Add recipe" }).click();
  await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
}

test("a whole recipe is typed without a sheet, line after line", async ({ page }) => {
  test.setTimeout(60_000);
  const api = await adminApi();
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/add-recipe");
  await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
  await page.getByLabel("Title").fill("Typed e2e");
  const line = page.getByRole("group", { name: "New ingredient" });
  const amount = line.getByRole("textbox", { name: "Amount" });
  const name = line.getByLabel("Ingredient");
  const rows = page.locator("[data-ingredient]");

  await test.step("the unit has room for a whole word on small phones, below the name", async () => {
    for (const width of [360, 430]) {
      await page.setViewportSize({ width, height: 800 });
      const [unitBox, nameBox] = [await line.getByLabel("Unit").boundingBox(), await line.getByLabel("Ingredient").boundingBox()];
      expect(unitBox!.width).toBeGreaterThanOrEqual(110);
      expect(nameBox!.y + nameBox!.height).toBeLessThanOrEqual(unitBox!.y);
    }
  });

  await test.step("Enter goes from the name to the amount, the unit and on to the next line", async () => {
    await name.tap();
    for (const [what, quantity, unit] of [["Broth", "250", "ml"], ["Eggs", "3", ""]] as const) {
      await page.keyboard.type(what);
      await page.keyboard.press("Enter");
      await expect(amount).toBeFocused();
      await page.keyboard.type(quantity);
      await page.keyboard.press("Enter");
      await expect(line.getByLabel("Unit")).toBeFocused();
      await page.keyboard.type(unit);
      await page.keyboard.press("Enter");
      await expect(name).toBeFocused();
      await expect(name).toHaveValue("");
      await expect(amount).toHaveValue("1");
      // The unit's list does not stay open behind the next line
      await expect(page.getByRole("listbox")).toHaveCount(0);
    }
    await expect(rows).toHaveText([/250 ml\s*Broth/, /3\s*Eggs/]);
  });

  await test.step("Add ingredient, tapped with a line open, starts the next one", async () => {
    await line.getByLabel("Ingredient").fill("Salt");
    await expect(page.getByRole("option", { name: "Salt" }).first()).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Add ingredient" }).tap();
    await expect(rows).toHaveCount(3);
    await expect(name).toBeFocused();
  });

  await test.step("a new group starts with its name", async () => {
    await page.getByRole("button", { name: "Add group" }).first().tap();
    // The only group has no name yet, so it asks which one is meant
    await page.getByRole("dialog", { name: "Add group" }).getByRole("option", { name: "Add another group" }).tap();
    const groupName = page.getByRole("textbox", { name: "Group name" });
    await expect(groupName).toBeFocused();
    // The closing sheet does not take the focus back
    await page.waitForTimeout(500);
    await expect(groupName).toBeFocused();
    await page.keyboard.type("Topping");
    await page.keyboard.press("Enter");
    await expect(name).toBeFocused();
    await name.fill("Chives");
  });

  await test.step("steps go on with Enter as well", async () => {
    await page.getByRole("button", { name: "Add step" }).tap();
    await expect(page.getByRole("textbox", { name: "Step 1" })).toBeFocused();
    await page.keyboard.type("Boil the broth for 10 minutes.");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("textbox", { name: "Step 2" })).toBeFocused();
    await page.keyboard.type("Add the rest.");
  });

  await page.getByRole("button", { name: "Save recipe" }).tap();
  await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
  const id = new URL(page.url()).pathname.split("/")[2];
  const saved = (await (await api.get(`/api/v1/recipes/${id}`)).json()) as { ingredientCategories: { name: string; ingredients: { name: string; amount: number; unit: string }[] }[] };
  expect(saved.ingredientCategories).toMatchObject([
    { name: "", ingredients: [{ name: "Broth", amount: 250, unit: "ml" }, { name: "Eggs", amount: 3, unit: "" }, { name: "Salt", amount: 1, unit: "" }] },
    { name: "Topping", ingredients: [{ name: "Chives" }] },
  ]);

  await test.step("tapping an ingredient opens its sheet, and Enter saves it into the form", async () => {
    await page.getByRole("button", { name: "Edit recipe" }).click();
    await rows.first().tap();
    const sheet = page.getByRole("dialog", { name: "Edit ingredient" });
    await sheet.getByRole("textbox", { name: "Amount" }).fill("300");
    await sheet.getByRole("textbox", { name: "Amount" }).press("Enter");
    await expect(sheet).toBeHidden();
    await expect(rows.first()).toContainText("300 ml");
    await expect(rows.first()).toBeFocused();
    await expect(page).toHaveURL(/\/edit\//);

    // Deleting puts the focus on the next one
    await rows.first().click();
    await sheet.getByRole("option", { name: "Delete ingredient" }).click();
    await expect(sheet).toBeHidden();
    await expect(rows.first()).toContainText("Eggs");
    await expect(rows.first()).toBeFocused();
  });

  await test.step("swiping the sheet away or tapping beside it asks before it drops what was typed", async () => {
    const sheet = page.getByRole("dialog", { name: "Edit ingredient" });
    const question = page.getByRole("alertdialog", { name: "Discard your changes?" });
    await rows.first().tap();
    const handle = sheet.locator("[data-slot=drawer-handle]");
    await handle.click({ trial: true });
    const place = (await handle.boundingBox())!.y;
    await sheet.getByRole("textbox", { name: "Note (optional)" }).fill("large");
    await swipeSheetDown(page, sheet);
    await question.getByRole("button", { name: "Keep editing" }).tap();
    await expect(question).toHaveCount(0);
    await expect(sheet.getByRole("textbox", { name: "Note (optional)" })).toHaveValue("large");
    // The sheet is back where it was
    await expect.poll(async () => Math.abs((await handle.boundingBox())!.y - place)).toBeLessThan(2);
    await page.touchscreen.tap(200, 20);
    await question.getByRole("button", { name: "Discard" }).tap();
    await expect(sheet).toHaveCount(0);
    await expect(rows.first()).not.toContainText("large");
    // Without a change it closes at once
    await rows.first().tap();
    await swipeSheetDown(page, sheet);
    await expect(sheet).toHaveCount(0);
    await expect(question).toHaveCount(0);
  });

  await test.step("a long unit stays in one piece in its row", async () => {
    await rows.first().tap();
    const sheet = page.getByRole("dialog", { name: "Edit ingredient" });
    await sheet.getByRole("textbox", { name: "Amount" }).fill("100");
    await sheet.getByLabel("Unit").fill("tablespoons");
    await sheet.getByRole("button", { name: "Save" }).tap();
    await expect(sheet).toHaveCount(0);
    const amountText = rows.first().locator(".ingredient-row__amount");
    await expect(amountText).toHaveText("100 tablespoons");
    // "100" and the unit below it
    expect(await amountText.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return new Set([...range.getClientRects()].map((rect) => rect.top)).size;
    })).toBe(2);
  });

  await test.step("an ingredient is dragged by its handle, and a group renamed from its menu", async () => {
    await dragHandleTo(page, page.getByRole("button", { name: "Drag to reorder Salt" }), rows.first());
    await expect(rows.first()).toContainText("Salt");
    // dnd-kit swallows clicks for 50 ms after a drop, faster than any finger
    await page.waitForTimeout(100);
    await chooseInMenu(page, "Topping", "Rename group");
    const name = page.getByRole("textbox", { name: "Group name" });
    await expect(name).toBeFocused();
    // The closing menu does not take the focus back
    await page.waitForTimeout(500);
    await expect(name).toBeFocused();
    await name.fill("On top");
    await name.press("Enter");
    await expect(page.getByRole("heading", { name: "On top" })).toBeVisible();
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect.poll(async () => ((await (await api.get(`/api/v1/recipes/${id}`)).json()) as typeof saved).ingredientCategories.map((group) => [group.name, ...group.ingredients.map((ingredient) => ingredient.name)])).toEqual([["", "Salt", "Eggs"], ["On top", "Chives"]]);
  });
  await api.delete(`/api/v1/recipes/${id}`);
  await api.dispose();
});

test("the unit field lists the units on focus, filters while typing and keeps free text", async ({ page }) => {
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/add-recipe");
  await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
  const unit = page.getByLabel("Unit", { exact: true });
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
  // The list stays transparent and out of reach until the phone keyboard has settled
  await expect(page.locator(".combo-box__popover")).toHaveCSS("opacity", "1");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole("listbox")).toBeHidden();
  const picked = await unit.inputValue();
  expect(picked.toLowerCase()).toContain("g");
  // The line has no name yet, so the pick leads there
  await expect(page.getByLabel("Ingredient", { exact: true })).toBeFocused();
  await unit.fill("knob of");
  await expect(unit).toHaveValue("knob of");
  // Tab leaves the line, which is a plain row then
  await page.keyboard.press("Tab");
  await expect(unit).toHaveCount(0);
  await expect(page.locator("[data-ingredient]")).toContainText("1 knob of");
});

test("the JSON import view has a way back to the form and out of the editor", async ({ page }) => {
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/add-recipe");
  await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
  await page.getByLabel("Title").fill("Kept in the form");
  await openJson(page);
  await expect(page.getByRole("button", { name: "Close without saving" })).toHaveCount(0);
  await page.getByLabel("Recipe JSON").fill("{ \"title\": \"Dropped\" }");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Import recipe" })).toBeVisible();
  await page.getByRole("button", { name: "Back to the form" }).click();
  await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Kept in the form");

  // Opened as the import page it leaves the editor, and asks first when JSON was pasted
  await page.goto("/add-recipe?import");
  await page.getByRole("option", { name: "Edit as JSON" }).click();
  await page.getByLabel("Recipe JSON").fill("{ \"title\": \"Pasted\" }");
  await page.getByRole("button", { name: "Back to the import" }).click();
  await page.getByRole("button", { name: "Back to the form" }).click();
  await expect(page.getByRole("heading", { name: "Discard your changes?" })).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await page.getByRole("option", { name: "Edit as JSON" }).click();
  await expect(page.getByLabel("Recipe JSON")).toHaveValue(/Pasted/);
  await page.goBack();
  await page.getByRole("button", { name: "Back to the form" }).click();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page).not.toHaveURL(/add-recipe/);
});

test("an ingredient links to a food: a picked suggestion, its picture, and another food from the sheet", async ({ page }) => {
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
