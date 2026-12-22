import { expect, test } from "@playwright/test";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const user = { name: "Nia", email: "nia@example.com", password: "lentil-stew-2027" };

test("the recipe page estimates nutrition per serving, and a user can hide it for themselves", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const api = await adminApi();
  await createUser(api, user);
  await api.dispose();
  const own = await signedInApi(user.email, user.password);
  // 400 g flour (364 kcal per 100 g) and four eggs of 50 g (143 kcal per 100 g), for four
  const recipeId = await createRecipe(own, {
    title: "Egg noodles",
    servings: 4,
    ingredients: [
      { name: "Flour", amount: 400, unit: "g" },
      { name: "Eggs", amount: 4, unit: "" },
      { name: "Salt", amount: 0, unit: "" },
    ],
  });
  await own.dispose();

  await signInThroughUi(page, user.email, user.password);

  await test.step("the card under the ingredients shows the estimate", async () => {
    await page.goto(`/recipe/${recipeId}`);
    await expect(page.getByRole("heading", { name: "Nutrition per serving" })).toBeVisible();
    await expect(page.getByText("About 440 kcal")).toBeVisible();
    await expect(page.getByText("Estimate based on 2 of 2 ingredients")).toBeVisible();
    await page.getByRole("button", { name: "About these numbers" }).click();
    await expect(page.getByRole("dialog")).toContainText("USDA FoodData Central");
    await page.keyboard.press("Escape");
  });

  await test.step("turned off in the settings, it is gone", async () => {
    await page.goto("/settings");
    const toggle = page.getByRole("switch", { name: "Show nutrition" });
    await expect(toggle).toBeChecked();
    await page.getByText("Show nutrition", { exact: true }).click();
    await expect(toggle).not.toBeChecked();
    await expect.poll(async () => (await (await page.request.get("/api/v1/me")).json()).user.showNutrition).toBe(false);
    await page.goto(`/recipe/${recipeId}`);
    await expect(page.getByRole("heading", { name: "Egg noodles" })).toBeVisible();
    await expect(page.getByText("Estimate based on", { exact: false })).toHaveCount(0);
  });
});
