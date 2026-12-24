import { expect, test } from "@playwright/test";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const planner = { name: "Tomas", email: "tomas@example.com", password: "mushroom-toast-2027" };

const addDays = (date: string, days: number) => {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};

test("the add sheet offers recipes that fit the rules and that use up what the days before buy, and the setting lets filling prefer them", async ({ page }, testInfo) => {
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

  await signInThroughUi(page, planner.email, planner.password);

  /** Tomorrow's card, named like "Thu 24"; on a Sunday tomorrow is in the next week */
  const openTomorrow = async () => {
    await page.goto("/meal-plan");
    const tomorrow = addDays(today, 1);
    const weekday = new Date(`${tomorrow}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
    const card = page.getByRole("group", { name: `${weekday} ${Number(tomorrow.slice(8))}`, exact: true });
    await expect(page.locator(".plan-day[data-today=true]")).toBeVisible();
    if ((await card.count()) === 0) await page.getByRole("button", { name: "Next week" }).click();
    return card;
  };

  await test.step("tomorrow's add sheet puts the recipe that shares mushrooms and parsley first", async () => {
    const day = await openTomorrow();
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

  await test.step("with a rule for the slot, the recipes that fit it come first, when picking and when swapping", async () => {
    const response = await own.post("/api/v1/meal-plan/rules", { data: { name: "Anything", slotIds: [dinner.id], weekdays: [1, 2, 3, 4, 5, 6, 7], noRepeatDays: 7 } });
    expect(response.status()).toBe(201);
    await own.dispose();
    const day = await openTomorrow();
    await day.getByRole("button", { name: /Add recipe for Dinner/ }).click();
    const dialog = page.getByRole("dialog");
    const fits = dialog.getByRole("list", { name: "Fits your rules" });
    // The toast uses up mushrooms and parsley; the risotto is planned within the week
    await expect(fits.getByRole("button")).toHaveText([/Mushroom toast.*Shares mushrooms and parsley with/, /Tomato salad/]);
    await expect(dialog.getByRole("list", { name: "Uses what you're buying" })).toHaveCount(0);
    await expect(dialog.getByRole("list", { name: "Recipes" }).getByRole("button")).toHaveCount(3);
    await fits.getByRole("button", { name: /Mushroom toast/ }).click();
    await expect(dialog).toBeHidden();
    await day.getByRole("button", { name: /Mushroom toast/ }).click();
    await page.getByRole("option", { name: "Swap recipe" }).click();
    await expect(fits.getByRole("button")).toHaveText([/Tomato salad/]);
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
