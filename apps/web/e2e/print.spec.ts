import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { signInThroughUi } from "./support/ui";

/** Counts the calls of window.print instead of opening the print dialog. */
async function stubPrint(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as unknown as { printCalls: number }).printCalls = 0;
    window.print = () => {
      (window as unknown as { printCalls: number }).printCalls++;
      window.dispatchEvent(new Event("beforeprint"));
    };
  });
}

// Builds on the instance and the administrator the flow spec sets up
test("the Print entry prints the recipe in the print layout: side column when it fits a page, stacked when it does not", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The layout is the same on every screen");
  test.setTimeout(90_000);

  const api = await adminApi();
  const shortId = await createRecipe(api, { title: "Print short sheet", servings: 2, ingredients: [{ name: "Flour", amount: 200, unit: "g" }, { name: "Salt", amount: 0, unit: "" }] });
  const manyIngredients = Array.from({ length: 45 }, (_, index) => ({ name: `Ingredient ${index + 1}`, amount: index + 1, unit: "g", info: "chopped" }));
  const response = await api.post("/api/v1/recipes", {
    data: {
      title: "Print long sheet",
      language: "en",
      visibility: "private",
      difficulty: 3,
      prepTime: 600,
      amountsTo: { amount: 4, unit: "servings" },
      note: "Keep the pan hot.",
      ingredientCategories: [{ name: "Everything", ingredients: manyIngredients }],
      stepCategories: [{ name: "Cook", steps: Array.from({ length: 12 }, (_, index) => ({ text: `Do step number ${index + 1} with care and patience, then wait a little while.` })) }],
    },
  });
  expect(response.status()).toBe(201);
  const longId = (await response.json()).id;

  await stubPrint(page);
  await signInThroughUi(page, admin.email, admin.password);

  await test.step("a short recipe prints in the side column layout, scaled, without photo, rating or the app", async () => {
    await page.goto(`/recipe/${shortId}`);
    await expect(page.getByRole("heading", { name: "Print short sheet" })).toBeVisible();
    await page.getByRole("button", { name: "Increase" }).click();
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("option", { name: "Print" }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { printCalls: number }).printCalls)).toBe(1);

    await page.emulateMedia({ media: "print" });
    const sheet = page.locator(".print-sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute("data-layout", "side");
    await expect(sheet.getByRole("heading", { name: "Print short sheet", level: 1 })).toBeVisible();
    await expect(sheet.getByText("300 g")).toBeVisible();
    await expect(sheet.getByText("3 servings")).toBeVisible();
    await expect(sheet.getByText("scaled from 2")).toBeVisible();
    // No recipe photo: the only picture is the Risu logo in the footer
    await expect(sheet.locator("img:not(.print-logo)")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Start cooking" })).toBeHidden();
    await expect(page.getByRole("button", { name: "More" })).toBeHidden();
  });

  await test.step("a recipe that is too long for a page stacks the ingredients over the steps", async () => {
    await page.emulateMedia({ media: "screen" });
    // The layout stays after printing: Chrome on Android captures the page only after afterprint
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await expect(page.locator("[data-print-root] .print-sheet")).toHaveCount(1);

    await page.goto(`/recipe/${longId}`);
    await expect(page.getByRole("heading", { name: "Print long sheet" })).toBeVisible();
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("option", { name: "Print" }).click();
    await page.emulateMedia({ media: "print" });
    const sheet = page.locator(".print-sheet");
    await expect(sheet).toHaveAttribute("data-layout", "stacked");
    await expect(sheet.getByText("Keep the pan hot.")).toBeVisible();
    await expect(sheet.getByRole("img", { name: "Difficulty 3 of 5" })).toBeVisible();
    // Steps run on from 1 to 12 in one numbering
    await expect(sheet.locator(".print-step i").last()).toHaveText("12");
  });
});
