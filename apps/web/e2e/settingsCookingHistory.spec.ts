import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { signInThroughUi } from "./support/ui";

// Builds on the instance and the administrator the flow spec sets up
test("the cooking history lists a cooked recipe and shows it in the calendar", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The recipe is made once");

  const api = await adminApi();
  const recipeId = await createRecipe(api, { title: "Cooking history stew" });
  expect((await api.post(`/api/v1/recipes/${recipeId}/cooked`, { data: {} })).status()).toBe(201);

  await signInThroughUi(page, admin.email, admin.password);

  await test.step("Settings leads to it from the Account group", async () => {
    await page.goto("/settings");
    await page.getByRole("option", { name: "Cooking history", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Cooking history", exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/settings\/cooking-history$/);
  });

  await test.step("the list shows the meal under Today", async () => {
    await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Cooking history stew/ })).toBeVisible();
    await expect(page.getByText(/^\d+ meals? · \d+ recipes?$/)).toBeVisible();
  });

  await test.step("the calendar marks today and lists the day's recipes, and the view survives a reload", async () => {
    await page.getByRole("radio", { name: "Calendar", exact: true }).click();
    await expect(page).toHaveURL(/view=calendar/);
    await expect(page.getByRole("button", { pressed: true, name: /^[A-Z][a-z]{2} \d+ \w+, [1-9]\d* meals? cooked$/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Cooking history stew/ })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("group", { name: "Days of the month" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Cooking history stew/ })).toBeVisible();
  });

  await test.step("there is no month ahead, and the previous month is empty", async () => {
    await expect(page.getByRole("button", { name: "Next month", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Previous month", exact: true }).click();
    await expect(page.getByText(/^Nothing cooked in /)).toBeVisible();
  });
});
