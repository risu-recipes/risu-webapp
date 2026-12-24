import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const user = { name: "Nia", email: "nia@example.com", password: "lentil-stew-2027" };
const cook = { name: "Ravi", email: "ravi@example.com", password: "barley-soup-2027" };
// 400 g flour (364 kcal per 100 g) and four eggs of 50 g (143 kcal per 100 g), for four: about 440 kcal a serving
const eggNoodles = [
  { name: "Flour", amount: 400, unit: "g" },
  { name: "Eggs", amount: 4, unit: "" },
];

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
    await expect(card.getByRole("button", { name: "From 2 of 2 ingredients" })).toBeVisible();
    await page.getByRole("button", { name: "How these numbers work" }).click();
    await expect(page.getByRole("dialog")).toContainText("2 of 2 ingredients count.");
    await expect(page.getByRole("dialog").getByRole("button", { name: "Add your daily needs" })).toBeVisible();
    await page.keyboard.press("Escape");
  });

  await test.step("on small phones every nutrient has its name and a bar, in both languages", async () => {
    const proteinName = { en: "Protein", de: "Eiweiß" };
    for (const language of ["de", "en"] as const) {
      await page.evaluate((id) => localStorage.setItem("language", id), language);
      for (const width of [320, 360, 390]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/recipe/${recipeId}`);
        await card.getByRole("button", { expanded: false }).first().click();
        const rows = card.locator(".nutrient-row");
        await expect(rows).toHaveCount(7);
        await expect(rows.first()).toContainText(proteinName[language]);
        await expect(rows.last()).toBeVisible();
        const problems = await rows.evaluateAll((elements) => elements.flatMap((row) => {
          const name = row.querySelector<HTMLElement>(".nutrient-row__name")!;
          const range = document.createRange();
          range.selectNodeContents(name);
          const isDrawn = [...range.getClientRects()].some(({ width: drawn, height }) => drawn > 15 && height > 10);
          const barWidth = row.querySelector(".meter__track")?.getBoundingClientRect().width ?? 0;
          return isDrawn && name.scrollWidth <= name.clientWidth && barWidth >= 40 ? [] : [`${name.textContent}: bar ${barWidth}`];
        }));
        expect(problems, `${language} at ${width}`).toEqual([]);
      }
    }
    await page.setViewportSize(testInfo.project.use.viewport!);
  });

  await test.step("the daily needs are set in Settings > Nutrition", async () => {
    await page.goto("/settings");
    await page.getByRole("option", { name: "Nutrition" }).click();
    await expect(page).toHaveURL(/\/settings\/nutrition$/);
    await page.getByRole("radio", { name: "Male", exact: true }).click();
    await page.getByRole("textbox", { name: "Born in" }).fill("1992");
    await page.getByRole("textbox", { name: "Height" }).fill("180");
    await page.getByRole("textbox", { name: "Weight" }).fill("78");
    await page.getByRole("option", { name: /^Activity/ }).click();
    await page.getByRole("dialog", { name: "How active are you?" }).getByRole("option", { name: /^A bit active/ }).click();
    await expect(page.getByText("About 2,390 kcal", { exact: true })).toBeVisible();
    // The goal slider moves in steps of 10% with the keyboard, keeping the weight in the middle
    const goal = page.getByRole("slider", { name: "Goal" });
    await expect(goal).toHaveAttribute("aria-valuetext", "Keep weight");
    await goal.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(goal).toHaveAttribute("aria-valuetext", "Lose a little, 10% less");
    await expect(page.getByText("About 2,150 kcal", { exact: true })).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("About 2,390 kcal", { exact: true })).toBeVisible();
    // The own number replaces the details while it is chosen; the details stay for when they are chosen again
    await page.getByRole("radio", { name: "My own number" }).click();
    await expect(page.getByRole("textbox", { name: "Daily calories" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Born in" })).toBeHidden();
    await page.getByRole("radio", { name: "From my details" }).click();
    await expect(page.getByRole("textbox", { name: "Born in" })).toHaveValue("1992");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await page.getByRole("option", { name: "Nutrition" }).click();
    await expect(page.getByText("About 2,390 kcal", { exact: true })).toBeVisible();
  });

  await test.step("the recipe compares with the user's own day and suggests servings", async () => {
    await page.goto(`/recipe/${recipeId}`);
    await expect(card.getByText("18% of your day")).toBeVisible();
    await expect(card.getByText("Suggested: 2 servings")).toBeVisible();
  });

  await test.step("turned off in the settings, it is gone", async () => {
    await page.goto("/settings/nutrition");
    const toggle = page.getByRole("switch", { name: "Show nutrition" });
    await expect(toggle).toBeChecked();
    await page.getByText("Show nutrition", { exact: true }).click();
    await expect(toggle).not.toBeChecked();
    await expect(page.getByText("Your daily needs")).toBeHidden();
    await expect(page.getByRole("button", { name: "Save" })).toBeHidden();
    await expect.poll(async () => (await (await page.request.get("/api/v1/me")).json()).user.showNutrition).toBe(false);
    await page.goto(`/recipe/${recipeId}`);
    await expect(page.getByRole("heading", { name: "Egg noodles" })).toBeVisible();
    await expect(card).toHaveCount(0);
  });
});

test("an admin sets the share of the day on a category, and the card suggests servings from it with the category's name", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");
  const categoryName = "Spec mornings";

  await test.step("the admin gives a new category a share of 30% in its sheet", async () => {
    await signInThroughUi(page, admin.email, admin.password);
    await page.goto("/admin/categories");
    await expect(page.getByText("Recipes in no category with a share count as a main meal, 35%.")).toBeVisible();
    await expect(page.getByRole("option", { name: /Breakfast/ })).toContainText("25% of the day");
    await page.getByRole("button", { name: "New category" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Name").fill(categoryName);
    await expect(sheet.getByText("Nutrition", { exact: true })).toBeVisible();
    await sheet.getByRole("textbox", { name: "Share of the day" }).fill("30");
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("option", { name: new RegExp(categoryName) })).toContainText("0 recipes · 30% of the day");
    await page.context().clearCookies();
  });

  const api = await adminApi();
  await createUser(api, cook);
  const categories = (await (await api.get("/api/v1/categories")).json()) as { id: string; name: string; mealShare: number | null }[];
  const category = categories.find((entry) => entry.name === categoryName)!;
  expect(category.mealShare).toBe(30);
  const own = await signedInApi(cook.email, cook.password);
  expect((await own.put("/api/v1/me/nutrition-profile", { data: { ownKcal: 2000 } })).ok()).toBe(true);
  const recipeId = await createRecipe(own, { title: "Morning noodles", servings: 4, ingredients: eggNoodles, categoryIds: [category.id] });
  await own.dispose();

  try {
    await test.step("the card's bar and its explanation name the category and its share", async () => {
      await signInThroughUi(page, cook.email, cook.password);
      await page.goto(`/recipe/${recipeId}`);
      const card = page.locator(".nutrition-card");
      // 2,000 × 30% = 600 kcal: 1½ servings of about 440
      await expect(card.getByText("Suggested: 1½ servings")).toBeVisible();
      await page.getByRole("button", { name: "Nutrition per serving" }).click();
      await expect(card.getByRole("meter", { name: /Spec mornings: about 30%/ })).toBeVisible();
      await page.getByRole("button", { name: "How these numbers work" }).click();
      await expect(page.getByRole("dialog")).toContainText(/Spec mornings: about [\d,]+ kcal, \d+% of your day/);
      const shares = page.getByRole("dialog").getByRole("list", { name: "Share of the day per category" });
      await expect(shares).toContainText(`${categoryName}30%`);
      await expect(shares.getByRole("listitem").last()).toHaveText("Anything else (main meal)35%");
    });
  } finally {
    await api.delete(`/api/v1/admin/categories/${category.id}`);
    await api.dispose();
  }
});
