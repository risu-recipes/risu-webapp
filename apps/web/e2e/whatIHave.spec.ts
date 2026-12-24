import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const user = { name: "Ines", email: "ines@example.com", password: "spinach-pie-2027" };
const planner = { name: "Tomas", email: "tomas@example.com", password: "mushroom-toast-2027" };

const addDays = (date: string, days: number) => {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};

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

const addFood = (page: Page, typed: string, name: string) => pickFood(page, "Foods you have", typed, name);

test("what I have: find recipes for the foods at home, see what is missing and put it on the shopping list", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");
  test.setTimeout(90_000);

  const api = await adminApi();
  await createUser(api, user);
  await api.dispose();
  const own = await signedInApi(user.email, user.password);
  const omeletteId = await createRecipe(own, {
    title: "Spinach omelette",
    ingredients: [
      { name: "Eggs", amount: 4, unit: "" },
      { name: "Spinach", amount: 200, unit: "g" },
      { name: "Feta", amount: 100, unit: "g" },
      { name: "Salt", amount: 1, unit: "pinch" },
    ],
  });
  const pieId = await createRecipe(own, {
    title: "Spinach pie",
    ingredients: [
      { name: "Spinach", amount: 300, unit: "g" },
      { name: "Feta", amount: 200, unit: "g" },
      { name: "Eggs", amount: 2, unit: "" },
      { name: "Filo pastry", amount: 250, unit: "g" },
      { name: "Butter", amount: 50, unit: "g" },
    ],
  });
  await createRecipe(own, {
    title: "Leek and potato soup",
    ingredients: [
      { name: "Potatoes", amount: 500, unit: "g" },
      { name: "Leeks", amount: 2, unit: "" },
      { name: "Feta", amount: 50, unit: "g" },
    ],
  });
  await own.post("/api/v1/shopping-list/clear");
  await own.dispose();

  await signInThroughUi(page, user.email, user.password);

  await test.step("the fridge chip opens what I have, with the foods the recipes use most", async () => {
    await page.getByRole("button", { name: "What I have" }).click();
    await expect(page).toHaveURL(/\/\?view=have$/);
    await expect(page.getByRole("heading", { name: "What can you cook today?" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Your recipes use these most" }).getByRole("button", { name: "Feta" })).toBeVisible();
    await expect(page.locator("p", { hasText: "Always at home:" })).toContainText("salt, black pepper, olive oil and 3 more count as there");
  });

  await test.step("foods picked from the suggestions group the recipes by what is missing", async () => {
    await addFood(page, "spin", "Spinach");
    await page.getByRole("list", { name: "Your recipes use these most" }).getByRole("button", { name: "Feta" }).click();
    await expect(page.getByRole("list", { name: "Your recipes use these most" }).getByRole("button", { name: "Feta" })).toHaveCount(0);
    await addFood(page, "egg", "Egg");
    await expect(page).toHaveURL(/foods=spinach%2Cfeta%2Cegg|foods=spinach,feta,egg/);
    const ready = page.getByRole("list", { name: /Ready to cook/ });
    await expect(ready.getByRole("link", { name: /Spinach omelette/ })).toContainText("uses eggs, feta, spinach");
    const almost = page.getByRole("list", { name: /Almost/ });
    await expect(almost.getByRole("link", { name: /Spinach pie/ })).toContainText("Missing: filo pastry");
    await page.getByRole("button", { name: "1 recipe with 2 missing" }).click();
    await expect(page.getByRole("link", { name: /Leek and potato soup/ })).toContainText("Missing:");
  });

  await test.step("a removed food goes from the URL and the results", async () => {
    await page.getByRole("combobox", { name: "Foods you have" }).click();
    await page.keyboard.press("Backspace");
    await expect(page).not.toHaveURL(/egg/);
    await addFood(page, "egg", "Egg");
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

  await test.step("a food always at home no longer counts as missing", async () => {
    await page.goto("/?view=have");
    await page.getByRole("button", { name: "Edit" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Always at home" })).toBeVisible();
    await pickFood(page, "Add a food", "filo", "Filo pastry");
    await expect(dialog.getByRole("button", { name: "Remove Filo pastry" })).toBeVisible();
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(dialog).toHaveCount(0);
    await page.goto(`/?view=have&foods=spinach,feta,egg`);
    await expect(page.getByRole("list", { name: /Ready to cook/ }).getByRole("link", { name: /Spinach pie/ })).toBeVisible();
    await expect(page.getByRole("list", { name: /Ready to cook/ }).getByRole("link", { name: /Spinach omelette/ })).toHaveAttribute("href", `/recipe/${omeletteId}?have=spinach%2Cfeta%2Cegg`);
  });
});

test("the add sheet suggests recipes that use up what the days before buy, and the setting lets filling prefer them", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");
  test.setTimeout(90_000);

  const api = await adminApi();
  await createUser(api, planner);
  await api.dispose();
  const own = await signedInApi(planner.email, planner.password);
  const risottoId = await createRecipe(own, {
    title: "Mushroom risotto",
    ingredients: [
      { name: "Mushrooms", amount: 300, unit: "g" },
      { name: "Parsley", amount: 20, unit: "g" },
      { name: "Rice", amount: 300, unit: "g" },
    ],
  });
  await createRecipe(own, {
    title: "Mushroom toast",
    ingredients: [
      { name: "Mushrooms", amount: 200, unit: "g" },
      { name: "Parsley", amount: 10, unit: "g" },
      { name: "Bread", amount: 200, unit: "g" },
    ],
  });
  await createRecipe(own, { title: "Tomato salad", ingredients: [{ name: "Tomatoes", amount: 500, unit: "g" }] });
  const day = new Date().toLocaleDateString("sv");
  const { plan } = (await (await own.get(`/api/v1/meal-plan?from=${day}&to=${day}`)).json()) as { plan: { today: string; slots: { id: string; name: string }[] } };
  const dinner = plan.slots.find((slot) => slot.name === "Dinner") ?? plan.slots[plan.slots.length - 1];
  const today = plan.today;
  const placed = await own.post("/api/v1/meal-plan/entries", { data: { date: today, slotId: dinner.id, recipeId: risottoId } });
  expect(placed.status()).toBe(201);
  await own.dispose();

  await signInThroughUi(page, planner.email, planner.password);

  await test.step("tomorrow's add sheet puts the recipe that shares mushrooms and parsley first", async () => {
    await page.goto("/meal-plan");
    const tomorrow = addDays(today, 1);
    // The day card is named like "Thu 24"; on a Sunday tomorrow is in the next week
    const weekday = new Date(`${tomorrow}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
    const day = page.getByRole("group", { name: `${weekday} ${Number(tomorrow.slice(8))}`, exact: true });
    await expect(page.locator(".plan-day[data-today=true]")).toBeVisible();
    if ((await day.count()) === 0) await page.getByRole("button", { name: "Next week" }).click();
    await day.getByRole("button", { name: /Add recipe for Dinner/ }).click();
    const dialog = page.getByRole("dialog");
    const suggestions = dialog.getByRole("list", { name: "Uses what you're buying" });
    await expect(suggestions.getByRole("button", { name: /Mushroom toast/ })).toContainText("Shares mushrooms and parsley with");
    await expect(suggestions.getByRole("button", { name: /Mushroom toast/ })).toContainText("+1 to buy");
    await expect(suggestions.getByRole("button", { name: /Tomato salad/ })).toHaveCount(0);
    await dialog.getByRole("button", { name: "How suggestions work" }).click();
    await expect(dialog.getByText("so less goes to waste")).toBeVisible();
    await dialog.getByRole("searchbox", { name: "Search recipes" }).fill("Tomato");
    await expect(suggestions).toHaveCount(0);
    await page.keyboard.press("Escape");
  });

  await test.step("using up ingredients is on in the plan settings and can be turned off", async () => {
    await page.goto("/meal-plan/settings");
    const toggle = page.getByRole("switch", { name: "Use up ingredients" });
    await expect(toggle).toBeChecked();
    await page.getByText("Use up ingredients", { exact: true }).click();
    await expect(toggle).not.toBeChecked();
    await page.reload();
    await expect(page.getByRole("switch", { name: "Use up ingredients" })).not.toBeChecked();
  });
});
