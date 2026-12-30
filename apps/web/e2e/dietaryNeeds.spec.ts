import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { adminApi, createUser, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const olga = { name: "Olga", email: "olga@example.com", password: "walnut-loaf-2027" };
const piet = { name: "Piet", email: "piet@example.com", password: "barley-soup-2027" };

async function addRecipe(api: APIRequestContext, title: string, ingredients: string[]): Promise<string> {
  const response = await api.post("/api/v1/recipes", {
    data: { title, language: "en", visibility: "household", ingredientCategories: [{ name: "", ingredients: ingredients.map((name, index) => ({ id: `i${index}`, name, amount: 200, unit: "g" })) }] },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).id;
}

test("the meal plan leaves out what somebody in the household can't eat, and marks what was added by hand", async ({ page }) => {
  test.setTimeout(120_000);
  const admin = await adminApi();
  await createUser(admin, olga);
  await createUser(admin, piet);
  await admin.dispose();
  const olgaApi = await signedInApi(olga.email, olga.password);
  const pietApi = await signedInApi(piet.email, piet.password);
  await olgaApi.post("/api/v1/household", { data: { name: "Hearth" } });
  await olgaApi.post("/api/v1/household/invites", { data: { username: "piet" } });
  const { invites } = (await (await pietApi.get("/api/v1/household/invites/received")).json()) as { invites: { id: string }[] };
  expect((await pietApi.post(`/api/v1/household/invites/${invites[0]!.id}/accept`, { data: { confirm: true } })).ok()).toBe(true);
  expect((await pietApi.put("/api/v1/me/dietary-needs", { data: { avoids: ["peanuts"] } })).ok()).toBe(true);

  const pho = await addRecipe(olgaApi, "Pho", ["Beef", "Fish sauce", "Peanuts"]);
  await addRecipe(olgaApi, "Satay tofu", ["Tofu", "Peanut butter"]);
  await addRecipe(olgaApi, "Rice bowl", ["Rice", "Broccoli"]);

  await signInThroughUi(page, olga.email, olga.password);

  await test.step("Olga says that she is vegetarian and does not eat sesame", async () => {
    await page.goto("/settings");
    await page.getByRole("option", { name: "Diet & allergies" }).click();
    await page.getByRole("option", { name: /^Vegetarian/ }).click();
    await page.getByRole("button", { name: /^Must not contain/ }).click();
    const sheet = page.getByRole("dialog", { name: "Must not contain" });
    await sheet.getByRole("button", { name: "Sesame" }).click();
    await sheet.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page).toHaveURL(/\/settings$/);
  });

  await test.step("both see each other's needs in the household", async () => {
    await page.goto("/settings/household");
    await expect(page.getByText("Vegetarian · no sesame")).toBeVisible();
    await expect(page.getByText("No peanuts")).toBeVisible();
  });

  await test.step("the recipe page warns her of what she does not eat, and only of that", async () => {
    await page.goto(`/recipe/${pho}`);
    await expect(page.getByText("Meat, fish", { exact: true })).toBeVisible();
  });

  await test.step("a rule matches what suits both, unless it ignores their needs", async () => {
    await page.goto("/meal-plan/rules/new");
    await page.getByRole("textbox", { name: "Name" }).fill("Anything");
    await expect(page.getByText("1 recipe matches")).toBeVisible();
    await page.getByRole("button", { name: /^Also must not contain/ }).click();
    const sheet = page.getByRole("dialog", { name: "Also must not contain" });
    await expect(sheet.getByText("For Piet:")).toBeVisible();
    await sheet.getByText("Ignore everyone's dietary needs").click();
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText("3 recipes match")).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("ignores dietary needs")).toBeVisible();
  });

  await test.step("a meal added by hand is marked in the plan, and its sheet says for whom", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const { plan } = (await (await olgaApi.get(`/api/v1/meal-plan?from=${today}&to=${today}`)).json()) as { plan: { today: string; slots: { id: string }[] } };
    expect((await olgaApi.post("/api/v1/meal-plan/entries", { data: { date: plan.today, slotId: plan.slots.at(-1)!.id, recipeId: pho } })).status()).toBe(201);
    await page.goto("/meal-plan");
    await expect(page.getByText("Meat, fish, peanuts", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Pho/ }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText("Olga: meat, fish")).toBeVisible();
    await expect(sheet.getByText("Piet: peanuts")).toBeVisible();
  });

  await olgaApi.dispose();
  await pietApi.dispose();
});
