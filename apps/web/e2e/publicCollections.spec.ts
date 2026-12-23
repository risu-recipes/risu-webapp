import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe, createUser } from "./support/api";
import { solidPng } from "./support/png";
import { dragHandleTo, expectFilterButtonInsideSearch, signInThroughUi } from "./support/ui";

const cleo = { name: "Cleo", email: "cleo.collections@example.com", password: "correct-horse-battery" };

// Builds on the instance and the administrator the flow spec sets up
test("collect recipes, make the collection public with its own picture, and find and save it from Discover", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  test.setTimeout(150_000);

  const api = await adminApi();
  const soupId = await createRecipe(api, { title: "Kuerbis Cream Soup", language: "de", visibility: "public", ingredients: [{ name: "Kürbis", amount: 500, unit: "g" }] });
  const breadId = await createRecipe(api, { title: "Pumpkin Bread", language: "en", visibility: "public", ingredients: [{ name: "Pumpkin", amount: 300, unit: "g" }] });
  await createUser(api, cleo);

  try {
    await signInThroughUi(page, admin.email, admin.password);

    await test.step("a recipe goes into a new collection from its page", async () => {
      await page.goto(`/recipe/${soupId}`);
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("option", { name: "Add to collection" }).click();
      await page.getByRole("button", { name: "New collection" }).click();
      await page.getByLabel("Name of the new collection").fill("Autumn favourites");
      await page.getByRole("button", { name: "Create and add" }).click();
      await expect(page.getByRole("checkbox", { name: /Autumn favourites/ })).toBeChecked();
      await page.getByRole("button", { name: "Done" }).click();
    });

    await test.step("a second recipe goes into the same collection", async () => {
      await page.goto(`/recipe/${breadId}`);
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("option", { name: "Add to collection" }).click();
      await page.getByRole("dialog").getByText("Autumn favourites").click();
      await expect(page.getByRole("checkbox", { name: /Autumn favourites/ })).toBeChecked();
      await page.getByRole("button", { name: "Done" }).click();
    });

    await test.step("the collections view of the recipe list opens it, and the recipes can be reordered", async () => {
      await page.goto("/");
      await page.getByRole("button", { name: "Collections" }).click();
      await expect(page).toHaveURL(/view=collections/);
      await page.getByRole("link", { name: /Autumn favourites/ }).click();
      await expect(page.getByRole("heading", { name: "Autumn favourites" })).toBeVisible();
      const titles = page.locator("li .row-title");
      await expect(titles).toHaveText(["Kuerbis Cream Soup", "Pumpkin Bread"]);

      await page.getByRole("button", { name: "Options for Pumpkin Bread" }).click();
      await page.getByRole("menuitem", { name: "Move up" }).click();
      await expect(titles).toHaveText(["Pumpkin Bread", "Kuerbis Cream Soup"]);
      await page.reload();
      await expect(titles).toHaveText(["Pumpkin Bread", "Kuerbis Cream Soup"]);

      await dragHandleTo(page, page.getByRole("button", { name: "Drag to reorder Kuerbis Cream Soup", exact: true }), page.locator("li").filter({ hasText: "Pumpkin Bread" }));
      await expect(titles).toHaveText(["Kuerbis Cream Soup", "Pumpkin Bread"]);
      await page.reload();
      await expect(titles).toHaveText(["Kuerbis Cream Soup", "Pumpkin Bread"]);

      await dragHandleTo(page, page.getByRole("button", { name: "Drag to reorder Pumpkin Bread", exact: true }), page.locator("li").filter({ hasText: "Kuerbis Cream Soup" }));
      await expect(titles).toHaveText(["Pumpkin Bread", "Kuerbis Cream Soup"]);
      // The controls wait for the save, so leave it finished
      await page.reload();
      await expect(titles).toHaveText(["Pumpkin Bread", "Kuerbis Cream Soup"]);
    });

    await test.step("making it public is saved", async () => {
      await page.getByRole("radio", { name: "Public", exact: true }).click();
      await expect.poll(async () => {
        const { items } = (await (await api.get("/api/v1/collections")).json()) as { items: { name: string; visibility: string }[] };
        return items.find((item) => item.name === "Autumn favourites")?.visibility;
      }).toBe("public");
    });

    await test.step("its own picture is chosen in the edit sheet and replaces the recipe pictures", async () => {
      await page.getByRole("button", { name: "Collection options" }).click();
      await page.getByRole("option", { name: "Edit details" }).click();
      const sheet = page.getByRole("dialog", { name: "Edit collection" });
      await sheet.locator("input[type=file]").setInputFiles({ name: "autumn.png", mimeType: "image/png", buffer: solidPng() });
      await expect(sheet.getByRole("button", { name: "Remove picture" })).toBeVisible();
      await sheet.getByRole("button", { name: "Save" }).click();
      await expect(sheet).toHaveCount(0);
      const picture = page.locator("img[src*=\"/images/collections/\"]");
      await expect(picture).toBeVisible();
      await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    });

    const other = await browser.newContext({ ...testInfo.project.use, storageState: undefined });
    const cleoPage = await other.newPage();
    await signInThroughUi(cleoPage, cleo.email, cleo.password);

    await test.step("Discover finds a recipe by an ingredient spelled without the umlaut", async () => {
      await cleoPage.getByRole("link", { name: "Open Discover" }).click();
      await expect(cleoPage).toHaveURL(/\/discover$/);
      await cleoPage.getByRole("searchbox", { name: "Search", exact: true }).fill("Kurbis");
      await expect(cleoPage).toHaveURL(/q=Kurbis/);
      await expect(cleoPage.getByRole("link", { name: /Kuerbis Cream Soup/ })).toBeVisible();
      await expect(cleoPage.getByRole("link", { name: /Pumpkin Bread/ })).toHaveCount(0);
    });

    await test.step("the language filter narrows the public recipes", async () => {
      await cleoPage.getByRole("searchbox", { name: "Search", exact: true }).fill("");
      await expect(cleoPage).not.toHaveURL(/q=/);
      await expect(cleoPage.getByRole("link", { name: /Pumpkin Bread/ })).toBeVisible();
      await expectFilterButtonInsideSearch(cleoPage);
      await cleoPage.getByRole("button", { name: "Filter and sort" }).click();
      await cleoPage.getByRole("radio", { name: "Deutsch" }).click();
      await expect(cleoPage).toHaveURL(/language=de/);
      await cleoPage.getByRole("button", { name: "Done" }).click();
      await expect(cleoPage.getByRole("link", { name: /Kuerbis Cream Soup/ })).toBeVisible();
      await expect(cleoPage.getByRole("link", { name: /Pumpkin Bread/ })).toHaveCount(0);
    });

    await test.step("a public collection is saved from the Discover collections chip", async () => {
      await cleoPage.getByRole("radio", { name: "Public collections" }).click();
      await expect(cleoPage.getByText("by Ada · 2 recipes")).toBeVisible();
      const cover = cleoPage.locator("img[src*=\"/images/collections/\"]");
      await expect(cover).toBeVisible();
      await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
      await cleoPage.getByRole("button", { name: "Save collection Autumn favourites" }).click();
      await expect(cleoPage.getByRole("button", { name: "Remove collection Autumn favourites from saved" })).toBeVisible();
    });

    await test.step("it shows up as saved in the collections of the recipe list, and opens read-only", async () => {
      await cleoPage.goto("/?view=collections");
      await cleoPage.getByRole("radio", { name: "Saved" }).click();
      await cleoPage.getByRole("link", { name: /Autumn favourites/ }).click();
      await expect(cleoPage.getByText("Collection by Ada")).toBeVisible();
      await expect(cleoPage.getByRole("switch")).toHaveCount(0);
      await expect(cleoPage.getByRole("button", { name: "Saved" })).toBeVisible();
      await expect(cleoPage.locator("li .row-title")).toHaveText(["Pumpkin Bread", "Kuerbis Cream Soup"]);
    });

    await other.close();
  } finally {
    const { items } = (await (await api.get("/api/v1/collections")).json()) as { items: { id: string }[] };
    for (const collection of items) await api.delete(`/api/v1/collections/${collection.id}`);
    for (const id of [soupId, breadId]) await api.delete(`/api/v1/recipes/${id}`);
    await api.dispose();
  }
});
