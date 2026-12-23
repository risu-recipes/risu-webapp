import { expect, test } from "@playwright/test";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const user = { name: "Nia", email: "nia@example.com", password: "lentil-stew-2027" };

test("the recipe page estimates nutrition per serving, suggests servings from a user's daily needs, and a user can hide it", async ({ page }, testInfo) => {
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
  const card = page.locator(".nutrition-card");

  await test.step("the card under the ingredients is compact and compares with a 2,000 kcal day", async () => {
    await page.goto(`/recipe/${recipeId}`);
    const toggle = page.getByRole("button", { name: "Nutrition per serving" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(card.getByText("About 440 kcal")).toBeVisible();
    await expect(card.getByText("22% of a 2,000 kcal day")).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(card.getByText("Estimate from 2 of 2 ingredients.")).toBeVisible();
    await expect(card.getByText("Make it about you")).toBeVisible();
    await page.getByRole("button", { name: "How these numbers work" }).click();
    await expect(page.getByRole("dialog")).toContainText("2 of 2 ingredients count here.");
    await page.keyboard.press("Escape");
  });

  await test.step("the daily needs are set in Settings > Nutrition", async () => {
    await page.goto("/settings");
    await page.getByRole("option", { name: "Nutrition" }).click();
    await expect(page).toHaveURL(/\/settings\/nutrition$/);
    await page.getByRole("radio", { name: "Male", exact: true }).click();
    await page.getByRole("textbox", { name: "Born in" }).fill("1992");
    await page.getByRole("textbox", { name: "Height" }).fill("180");
    await page.getByRole("textbox", { name: "Weight" }).fill("78");
    await page.getByText("A bit active", { exact: true }).click();
    await expect(page.getByText("About 2,390 kcal", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole("option", { name: /Nutrition/ })).toContainText("About 2,390 kcal a day");
  });

  await test.step("the recipe compares with the user's own day and suggests servings", async () => {
    await page.goto(`/recipe/${recipeId}`);
    await expect(card.getByText("18% of your day")).toBeVisible();
    await expect(card.getByText("For you: 2 servings")).toBeVisible();
  });

  await test.step("turned off in the settings, it is gone", async () => {
    await page.goto("/settings/nutrition");
    const toggle = page.getByRole("switch", { name: "Show nutrition" });
    await expect(toggle).toBeChecked();
    await page.getByText("Show nutrition", { exact: true }).click();
    await expect(toggle).not.toBeChecked();
    await expect.poll(async () => (await (await page.request.get("/api/v1/me")).json()).user.showNutrition).toBe(false);
    await page.goto(`/recipe/${recipeId}`);
    await expect(page.getByRole("heading", { name: "Egg noodles" })).toBeVisible();
    await expect(card).toHaveCount(0);
  });
});
