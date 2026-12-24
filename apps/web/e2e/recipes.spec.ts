import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe, patchSettings } from "./support/api";
import { expectFilterButtonInsideSearch, signInThroughUi } from "./support/ui";

// Builds on the instance and the administrator the flow spec sets up
test("find, open, cook, share and delete a recipe", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  test.setTimeout(120_000);

  const api = await adminApi();
  const [category] = (await (await api.get("/api/v1/categories")).json()) as { id: string; name: string }[];
  const [label] = (await (await api.get("/api/v1/labels")).json()) as { id: string; text: string }[];
  const pastaId = await createRecipe(api, {
    title: "Pasta e2e",
    categoryIds: [category.id],
    ingredients: [{ name: "Flour", amount: 1, unit: "lb" }],
  });
  const stewId = await createRecipe(api, { title: "Stew e2e" });
  await createRecipe(api, { title: "Salad e2e" });
  expect((await api.put(`/api/v1/recipes/${stewId}/labels`, { data: { labelIds: [label.id] } })).ok()).toBe(true);

  await signInThroughUi(page, admin.email, admin.password);

  await test.step("the search is as tall as the discover button and the chip row has no scroll bar", async () => {
    const search = page.locator(".search-field__group").first();
    const discover = page.getByRole("link", { name: "Open Discover" });
    expect((await search.boundingBox())!.height).toBe((await discover.boundingBox())!.height);
    const chipRow = page.locator(".scroll-row").first();
    await expect(chipRow).toBeVisible();
    expect(await chipRow.evaluate((row) => getComputedStyle(row).scrollbarWidth)).toBe("none");
  });

  await test.step("search narrows the list", async () => {
    await page.getByRole("searchbox", { name: "Search recipes" }).fill("e2e");
    await expect(page).toHaveURL(/q=e2e/);
    await expect(page.getByRole("link", { name: /e2e/ })).toHaveCount(3);
    await page.getByRole("searchbox", { name: "Search recipes" }).fill("pasta");
    await expect(page.getByRole("link", { name: /e2e/ })).toHaveCount(1);
    await expect(page.getByRole("link", { name: /Pasta e2e/ })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search recipes" }).fill("e2e");
  });

  await test.step("the category chip filters the list and the URL keeps it", async () => {
    await page.getByRole("radio", { name: category.name }).click();
    await expect(page).toHaveURL(/categories=/);
    await expect(page.getByRole("link", { name: /e2e/ })).toHaveCount(1);
    await page.reload();
    await expect(page.getByRole("link", { name: /Pasta e2e/ })).toBeVisible();
    await page.getByRole("radio", { name: "All" }).click();
    await expect(page.getByRole("link", { name: /e2e/ })).toHaveCount(3);
  });

  await test.step("a label chosen in the filter sheet filters the list", async () => {
    await expectFilterButtonInsideSearch(page);
    await page.getByRole("button", { name: "Filter and sort" }).click();
    await page.getByRole("button", { name: label.text }).click();
    await expect(page.getByRole("button", { name: "Show 1 recipe" })).toBeVisible();
    await page.getByRole("button", { name: "Show 1 recipe" }).click();
    await expect(page).toHaveURL(/labels=/);
    await expect(page.getByRole("link", { name: /e2e/ })).toHaveCount(1);
    await expect(page.getByRole("link", { name: /Stew e2e/ })).toBeVisible();
  });

  await test.step("a search without a match offers to clear it", async () => {
    await page.getByRole("searchbox", { name: "Search recipes" }).fill("lasagne");
    await expect(page.getByRole("heading", { name: /No recipes match/ })).toBeVisible();
  });

  await test.step("the servings scale the amounts and the unit setting converts them", async () => {
    await page.goto(`/recipe/${pastaId}`);
    await expect(page.getByRole("heading", { name: "Pasta e2e" })).toBeVisible();
    await expect(page.getByText("1 lb")).toBeVisible();
    await page.getByRole("button", { name: "Increase" }).click();
    // A scaled amount is rounded and named like a converted one
    await expect(page.getByText("1 ½ lb")).toBeVisible();

    await page.goto("/settings");
    await page.getByRole("option", { name: /^Units/ }).click();
    await page.getByRole("listbox", { name: "Units" }).getByRole("option", { name: "Metric" }).click();
    await expect.poll(async () => (await (await page.request.get("/api/v1/me")).json()).user.units).toBe("metric");
    await page.goto(`/recipe/${pastaId}`);
    await expect(page.getByText("680 g")).toBeVisible();
  });

  await test.step("cooked it counts, and a wrong tap can be taken back", async () => {
    const markCooked = async () => {
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("option", { name: "Mark as cooked" }).click();
    };
    await expect(page.getByText(/^Cooked \d/)).toHaveCount(0);
    await markCooked();
    await expect(page.getByText("Cooked 1×")).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText(/^Cooked \d/)).toHaveCount(0);
    await markCooked();
    await expect(page.getByText("Cooked 1×")).toBeVisible();
    // The ⋯ sheet does not count it a second time
    await page.getByRole("button", { name: "More" }).click();
    await expect(page.getByRole("option", { name: "Marked as cooked" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  await test.step("the cooked history lists the entry and can delete it", async () => {
    await page.getByRole("button", { name: "Cooked 1×" }).click();
    const dialog = page.getByRole("dialog", { name: "Cooking history" });
    await expect(dialog.getByRole("listitem")).toHaveCount(1);
    await dialog.getByRole("button", { name: /^Remove the entry of/ }).click();
    await expect(dialog.getByText("Not cooked yet")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/^Cooked \d/)).toHaveCount(0);
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("option", { name: "Mark as cooked" }).click();
    await expect(page.getByText("Cooked 1×")).toBeVisible();
  });

  await test.step("the count follows without the live channel too", async () => {
    const offlineId = await createRecipe(api, { title: "Offline count" });
    await page.route("**/api/v1/live", (route) => route.abort());
    await page.goto(`/recipe/${offlineId}`);
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("option", { name: "Mark as cooked" }).click();
    await expect(page.getByText("Cooked 1×")).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).last().click();
    await expect(page.getByText(/^Cooked \d/)).toHaveCount(0);
    await page.unroute("**/api/v1/live");
    expect((await api.delete(`/api/v1/recipes/${offlineId}`)).ok()).toBe(true);
    await page.goto(`/recipe/${pastaId}`);
  });

  await test.step("the owner changes who can see the recipe", async () => {
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("option", { name: /^Visibility/ }).click();
    await page.getByRole("listbox", { name: "Who can see it" }).getByRole("option", { name: /^Household/ }).click();
    await expect.poll(async () => (await (await api.get(`/api/v1/recipes/${pastaId}`)).json()).visibility).toBe("household");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // A tap on the page behind the sheet closes it
    await page.getByRole("button", { name: "More" }).click();
    await expect(page.getByRole("option", { name: /^Visibility/ })).toContainText("Household");
    await page.mouse.click(195, 60);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  await test.step("a double tap on the button opens the sheet and closes it again, and it never gets stuck", async () => {
    // The second tap lands on the backdrop while the sheet still slides in; React Aria once left it stuck in its exit
    for (let round = 0; round < 5; round++) {
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("dialog").waitFor({ state: "attached" });
      await page.mouse.click(195, 30);
      await expect(page.locator(".drawer__backdrop")).toHaveCount(0);
    }
  });

  await test.step("deleting takes one confirm, without typing the title", async () => {
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("option", { name: "Delete recipe" }).click();
    await expect(page.getByRole("alertdialog").getByRole("textbox")).toHaveCount(0);
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: /Pasta e2e/ })).toHaveCount(0);
    await page.goto(`/recipe/${pastaId}`);
    await expect(page.getByRole("heading", { name: "This recipe is not available" })).toBeVisible();
  });

  await test.step("a visitor opens a public recipe read-only", async () => {
    const publicId = await createRecipe(api, { title: "Public e2e", visibility: "public" });
    await patchSettings(api, { publicContent: true });
    try {
      const visitor = await page.context().browser()!.newContext({ baseURL: page.url() ? new URL(page.url()).origin : undefined });
      const visitorPage = await visitor.newPage();
      await visitorPage.goto(`/recipe/${publicId}`);
      await expect(visitorPage.getByRole("heading", { name: "Public e2e" })).toBeVisible();
      await expect(visitorPage.getByText(`by ${admin.name}`)).toBeVisible();
      await expect(visitorPage.getByRole("button", { name: "More" })).toHaveCount(0);
      await expect(visitorPage.getByRole("button", { name: "Cooked it" })).toHaveCount(0);
      await visitor.close();
    } finally {
      await patchSettings(api, { publicContent: false });
    }
  });

  await test.step("clean up", async () => {
    // The other specs expect the instance as the setup left it
    for (const recipe of ((await (await api.get("/api/v1/recipes?scope=mine&pageSize=200")).json()) as { items: { id: string; title: string }[] }).items) {
      if (recipe.title.endsWith("e2e")) await api.delete(`/api/v1/recipes/${recipe.id}`);
    }
    await api.patch("/api/v1/me/preferences", { data: { units: "original" } });
    await api.dispose();
  });
});
