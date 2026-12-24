import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { adminApi, createRecipe, createUser, patchSettings, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const user = { name: "Ines", email: "ines@example.com", password: "spinach-pie-2027" };
const other = { name: "Kavi", email: "kavi@example.com", password: "paneer-curry-2027" };

const newcomer = { name: "Noor", email: "noor@example.com", password: "empty-fridge-2027" };

const grams = (...names: string[]) => names.map((name) => ({ name, amount: 200, unit: "g" }));

/** Types into a food field and taps the suggestion (the list closes on scrolling, so it is hit where it is) */
async function pickFood(page: Page, field: string, typed: string, name: string) {
  const input = page.getByRole("combobox", { name: field });
  await input.click();
  await input.pressSequentially(typed);
  const option = page.getByRole("option", { name, exact: true });
  await expect(option).toBeVisible();
  await expect(page.locator(".combo-box__popover")).not.toHaveCSS("opacity", "0");
  const box = (await option.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(input).toHaveValue("");
}

/** Checks in both languages and on small phones that the element is there and the page does not scroll sideways */
async function expectNoSidewaysScroll(page: Page, locator: Locator) {
  const { width, height } = page.viewportSize()!;
  for (const language of ["de", "en"]) {
    await page.evaluate((id) => localStorage.setItem("language", id), language);
    await page.reload();
    for (const narrow of [320, 360]) {
      await page.setViewportSize({ width: narrow, height: 800 });
      await expect(locator).toBeVisible();
      const [pageWidth, isCutOff] = await locator.evaluate((element) => [document.documentElement.scrollWidth, element.scrollWidth > element.clientWidth] as const);
      expect({ pageWidth, isCutOff }, `${language} at ${narrow}`).toEqual({ pageWidth: narrow, isCutOff: false });
    }
  }
  await page.setViewportSize({ width, height });
}

/** Turns the recipes from Discover on or off in the sheet behind the ⋯, and closes it */
async function switchEveryone(page: Page, isOn: boolean) {
  await page.getByRole("button", { name: "More options" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByText("Include recipes from Discover").click();
  await expect(sheet.getByRole("switch")).toBeChecked({ checked: isOn });
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
}

const food = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("what can I cook: tap the foods at home, see what is missing, and find recipes like others", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");
  test.setTimeout(120_000);

  const api = await adminApi();
  await createUser(api, user);
  await createUser(api, other);
  await createUser(api, newcomer);
  const own = await signedInApi(user.email, user.password);
  const omeletteId = await createRecipe(own, { title: "Spinach omelette", ingredients: [...grams("Spinach", "Feta"), { name: "Eggs", amount: 4, unit: "" }, { name: "Salt", amount: 1, unit: "pinch" }] });
  const pieId = await createRecipe(own, { title: "Spinach pie", ingredients: [...grams("Spinach", "Feta", "Filo pastry", "Butter"), { name: "Eggs", amount: 2, unit: "" }] });
  await createRecipe(own, { title: "Leek and potato soup", ingredients: grams("Potatoes", "Leeks", "Feta") });
  await createRecipe(own, { title: "Fruit salad", ingredients: grams("Apples", "Bananas") });
  await createRecipe(own, { title: "Winter stew", ingredients: grams("Carrots", "Celery", "Beef", "Rice", "Peas", "Mushrooms") });
  await own.post("/api/v1/shopping-list/clear");
  await own.dispose();
  const theirs = await signedInApi(other.email, other.password);
  const bakeId = await createRecipe(theirs, { title: "Spinach and feta bake", visibility: "public", ingredients: grams("Spinach", "Feta", "Potatoes") });
  await createRecipe(theirs, { title: "Secret spinach", ingredients: grams("Spinach", "Feta") });
  await createRecipe(theirs, { title: "Spinach dip", visibility: "public", ingredients: grams("Spinach", "Feta") });
  await theirs.dispose();

  await signInThroughUi(page, user.email, user.password);

  await test.step("the chip on the recipe list opens the foods the recipes use most, and nothing to show yet", async () => {
    await page.getByRole("link", { name: "What can I cook?" }).click();
    await expect(page).toHaveURL(/\/what-can-i-cook$/);
    await expect(page.getByRole("heading", { level: 1, name: "What can I cook?" })).toBeFocused();
    await expect(food(page, "Feta")).toBeVisible();
    await expect(page.getByRole("button", { name: "Pick an ingredient" })).toBeDisabled();
    // Both tabs have the same field, so nothing below it moves when switching
    const foodField = await page.locator(".food-combo input").boundingBox();
    await page.getByRole("radio", { name: "Something like…" }).click();
    expect(await page.locator(".search-field__group").boundingBox()).toEqual(foodField);
    await page.getByRole("radio", { name: "With what I have" }).click();
    await expect(food(page, "Feta")).toBeVisible();
  });

  await test.step("every tap counts the recipes, and quick taps are all kept", async () => {
    // One after the other in the page itself, faster than any finger
    await page.evaluate(() => {
      for (const name of ["Feta", "Spinach"]) [...document.querySelectorAll<HTMLElement>(".food-chip")].find((chip) => chip.textContent === name)?.click();
    });
    await expect(food(page, "Feta")).toHaveAttribute("aria-pressed", "true");
    await expect(food(page, "Spinach")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Show 3 recipes" })).toBeEnabled();
    await pickFood(page, "Search ingredients", "quail", "Quail egg");
    await expect(page.getByRole("toolbar", { name: "Eggs, meat and fish" }).getByRole("button", { name: "Quail eggs" })).toHaveAttribute("aria-pressed", "true");
    await food(page, "Quail eggs").click();
    await food(page, "Eggs").click();
    await expect(page).toHaveURL(/foods=feta%2Cspinach%2Cegg$/);
    await page.reload();
    await expect(food(page, "Eggs")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("3 picked.")).toBeVisible();
  });

  await test.step("opened from a link, back leads to the recipe list, also after a tap", async () => {
    const link = await page.context().newPage();
    await link.goto("/what-can-i-cook?foods=feta");
    await food(link, "Spinach").click();
    await expect(link).toHaveURL(/foods=feta%2Cspinach$/);
    await link.getByRole("button", { name: "Back" }).click();
    await expect(link.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
    await link.close();
  });

  await test.step("the results list what is ready first, then what is missing", async () => {
    await page.getByRole("button", { name: "Show 3 recipes" }).click();
    await expect(page).toHaveURL(/\/what-can-i-cook\/results\?/);
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await expect(page.getByRole("list", { name: "Ready to cook" }).getByRole("link", { name: /Spinach omelette/ })).toHaveAttribute("href", `/recipe/${omeletteId}?have=feta%2Cspinach%2Cegg`);
    const almost = page.getByRole("list", { name: "Almost there" }).getByRole("link");
    await expect(almost).toHaveText([/Spinach pie.*Missing: filo pastry/, /Leek and potato soup.*Missing: (leeks, potatoes|potatoes, leeks)/]);
    await switchEveryone(page, true);
    await expect(page.getByRole("link", { name: /Spinach dip.*by Kavi/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Secret/ })).toHaveCount(0);
  });

  await test.step("back from a recipe keeps the place in the results, and back from there the picks", async () => {
    await page.setViewportSize({ width: 412, height: 420 });
    const pie = page.getByRole("link", { name: /Leek and potato soup/ });
    await pie.scrollIntoViewIfNeeded();
    const left = await page.evaluate(() => window.scrollY);
    expect(left).toBeGreaterThan(50);
    await pie.click();
    await expect(page.getByRole("heading", { level: 1, name: "Leek and potato soup" })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/from=everyone$/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(left);
    await page.setViewportSize({ width: 412, height: 839 });
    await page.getByRole("button", { name: /Change$/ }).click();
    await expect(page).toHaveURL(/\/what-can-i-cook\?foods=feta%2Cspinach%2Cegg&from=everyone$/);
    await expect(food(page, "Eggs")).toHaveAttribute("aria-pressed", "true");
  });

  await test.step("the recipes from Discover stay included after Change and a reload, and the count follows the switch", async () => {
    await page.reload();
    await expect(page.getByRole("button", { name: "Show 5 recipes" })).toBeVisible();
    await switchEveryone(page, false);
    await expect(page.getByRole("button", { name: "Show 3 recipes" })).toBeVisible();
    await switchEveryone(page, true);
    await page.getByRole("button", { name: "Show 5 recipes" }).click();
    await expect(page.getByRole("link", { name: /Spinach dip/ })).toBeVisible();
  });

  await test.step("the recipe shows what you have of it and adds what is missing to the shopping list", async () => {
    await page.getByRole("link", { name: /Spinach pie/ }).click();
    await expect(page).toHaveURL(new RegExp(`/recipe/${pieId}\\?have=`));
    await expect(page.getByText("You have 4 of 5. Filo pastry is missing.")).toBeVisible();
    await expect(page.getByRole("img", { name: "Always at home" })).toHaveCount(1);
    await page.getByRole("button", { name: "Add 1 missing to the shopping list" }).click();
    await expect(page.getByText("Added to shopping list")).toBeVisible();
    await page.goto("/shopping-list");
    await expect(page.getByText("Filo pastry")).toBeVisible();
    await expect(page.getByText("Spinach", { exact: true })).toHaveCount(0);
  });

  await test.step("the button for what is missing fits small phones", async () => {
    await page.goto(`/recipe/${pieId}?have=feta`);
    await expect(page.getByText("You have 2 of 5.")).toBeVisible();
    await expectNoSidewaysScroll(page, page.locator(".have-card .button"));
  });

  await test.step("when nothing matches, the closest recipes are shown with what they miss", async () => {
    await page.goto("/what-can-i-cook?foods=carrot");
    const button = page.getByRole("button", { name: /^(Show the closest recipe|Besten Treffer anzeigen)$/ });
    await expectNoSidewaysScroll(page, button);
    await button.click();
    const row = page.getByRole("list", { name: /^(Closest recipes|Kommt nah dran)$/ }).getByRole("link", { name: /Winter stew/ });
    await expect(row).toContainText(/Missing: .+, .+, .+ and 2 more/);
    await expectNoSidewaysScroll(page, row);
    await row.click();
    await expect(page.getByText("You have 1 of 6.")).toBeVisible();
  });

  await test.step("a food added to Always at home no longer counts as missing", async () => {
    await page.goto("/what-can-i-cook?foods=feta,spinach,egg");
    await page.getByRole("button", { name: "More options" }).click();
    await page.getByRole("option", { name: "Always at home" }).click();
    const dialog = page.getByRole("dialog", { name: "Always at home" });
    await expect(dialog.getByRole("heading", { name: "Always at home" })).toBeVisible();
    await pickFood(page, "Add a food", "filo", "Filo pastry");
    await expect(dialog.getByRole("button", { name: "Remove Filo pastry" })).toBeVisible();
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", { name: "Show 3 recipes" }).click();
    await expect(page.getByRole("list", { name: "Ready to cook" }).getByRole("link", { name: /Spinach pie/ })).toBeVisible();
  });

  await test.step("someone without recipes gets everyone's, on small phones too", async () => {
    const context = await browser.newContext({ viewport: { width: 412, height: 839 } });
    const phone = await context.newPage();
    await signInThroughUi(phone, newcomer.email, newcomer.password);
    await phone.goto("/what-can-i-cook");
    await food(phone, "Feta").click();
    await expectNoSidewaysScroll(phone, phone.getByRole("button", { name: /^(Show 2 recipes from everyone|2 Rezepte von allen anzeigen)$/ }));
    await phone.getByRole("button", { name: "Show 2 recipes from everyone" }).click();
    await expect(phone).toHaveURL(/from=everyone$/);
    await expect(phone.getByRole("link", { name: /Spinach dip.*by Kavi/ })).toBeVisible();
    await switchEveryone(phone, false);
    await phone.getByRole("button", { name: "Show 2 recipes from everyone" }).click();
    await expect(phone.getByRole("link", { name: /Spinach dip/ })).toBeVisible();
    // From Discover everyone's recipes are included from the start, and back leads there again
    await phone.goto("/discover");
    await phone.getByRole("link", { name: "What can I cook?" }).click();
    await expect(phone).toHaveURL(/\/what-can-i-cook\?from=everyone$/);
    await food(phone, "Feta").click();
    await expect(phone.getByRole("button", { name: "Show 2 recipes", exact: true })).toBeVisible();
    await phone.getByRole("button", { name: "Back" }).click();
    await expect(phone.getByRole("heading", { level: 1, name: "Discover" })).toBeVisible();
    await context.close();
  });

  await test.step("a recipe ends with others like it, and See all leads to everyone's", async () => {
    await page.goto(`/recipe/${pieId}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const more = page.getByRole("region", { name: "More like this" });
    await expect(more.getByRole("link", { name: /Spinach omelette/ })).toBeVisible();
    await expect(more.getByRole("link", { name: /Secret|Fruit/ })).toHaveCount(0);
    await more.getByRole("link", { name: "See all" }).click();
    await expect(page).toHaveURL(/from=everyone$/);
    await expect(page.getByRole("list", { name: "Similar recipes" }).getByRole("link", { name: /Spinach and feta bake.*by Kavi.*Shares/ })).toBeVisible();
  });

  await test.step("the picker finds more like several recipes", async () => {
    await page.getByRole("button", { name: /^Like Spinach pie.*Change$/ }).click();
    await expect(page.getByRole("button", { name: "Spinach pie" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Leek and potato soup" }).click();
    await expect(page.getByText("2 picked.")).toBeVisible();
    await page.getByRole("button", { name: /^Show \d similar recipes$/ }).click();
    await expect(page.getByRole("list", { name: "Similar recipes" }).getByRole("link", { name: /Spinach omelette/ })).toBeVisible();
    await expect(page.getByRole("list", { name: "Similar recipes" }).getByRole("link", { name: /Spinach pie|Leek/ })).toHaveCount(0);
  });

  await test.step("a visitor gets public recipes like it, but not the page", async () => {
    await patchSettings(api, { publicContent: true });
    const context = await browser.newContext();
    const visitor = await context.newPage();
    await visitor.goto(`/recipe/${bakeId}`);
    await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
    await visitor.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const more = visitor.getByRole("region", { name: "More like this" });
    await expect(more.getByRole("link", { name: /Spinach dip/ })).toBeVisible();
    await expect(more.getByRole("link", { name: /Secret|See all/ })).toHaveCount(0);
    await visitor.goto("/what-can-i-cook");
    await expect(visitor).toHaveURL(/\/login/);
    await context.close();
    await patchSettings(api, { publicContent: false });
    await api.dispose();
  });
});
