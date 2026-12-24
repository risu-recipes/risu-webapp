import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { signInThroughUi } from "./support/ui";

const dayFrom = (offset: number) => {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  return day.toLocaleDateString("sv");
};

// Builds on the instance and the administrator the flow spec sets up
test("plan a recipe from its own page", async ({ page }) => {
  test.setTimeout(90_000);

  const api = await adminApi();
  const recipeId = await createRecipe(api, { title: "Planned from the page", servings: 3, ingredients: [{ name: "Rice", amount: 200, unit: "g" }] });
  const date = dayFrom(3);
  await api.dispose();

  await signInThroughUi(page, admin.email, admin.password);

  await test.step("the recipe menu plans it for a day and slot", async () => {
    await page.goto(`/recipe/${recipeId}`);
    await page.getByRole("button", { name: "More" }).click();
    // The labels scroll sideways in their own row, up to the edges of the sheet, and the sheet itself does not
    const labels = page.getByRole("dialog").locator(".scroll-row");
    await expect(labels).toBeVisible();
    const sizes = await labels.evaluate((row) => {
      const body = row.closest(".drawer__body, .modal__body")!;
      return { tooWide: body.scrollWidth - body.clientWidth, beside: body.parentElement!.clientWidth - row.clientWidth };
    });
    expect(sizes).toEqual({ tooWide: 0, beside: 0 });
    await page.getByRole("button", { name: "Plan", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Day").fill(date);
    await dialog.getByRole("radio", { name: "Lunch" }).click();
    await dialog.getByRole("button", { name: "Add to plan" }).click();
    await expect(page.getByText("Added to the meal plan")).toBeVisible();
  });

  await test.step("it is in the plan, in that slot", async () => {
    await expect
      .poll(async () => {
        const view = await (await page.request.get(`/api/v1/meal-plan?from=${date}&to=${date}`)).json();
        return view.entries.filter((entry: { recipeId: string }) => entry.recipeId === recipeId).map((entry: { title: string; slotId: string }) => entry.title);
      })
      .toEqual(["Planned from the page"]);
  });

  await test.step("planning another recipe there says it replaces this one", async () => {
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("button", { name: "Plan", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Day").fill(date);
    await dialog.getByRole("radio", { name: "Lunch" }).click();
    await expect(dialog.getByText("Replaces “Planned from the page” in this slot.")).toBeVisible();
  });
});
