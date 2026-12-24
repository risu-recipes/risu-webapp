import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { dragHandleTo, longPress, signInThroughUi } from "./support/ui";

const rike = { name: "Rike", email: "rike.collections@example.com", password: "leek-gratin-2027" };

const link = (page: Page, name: string) => page.getByRole("link", { name: new RegExp(name) });
const count = (page: Page, number: number) => page.getByRole("status").getByText(`${number} selected`, { exact: true });
const searchField = (page: Page) => page.getByRole("searchbox", { name: "Search collections" });

async function createCollection(api: APIRequestContext, name: string, visibility: string, recipeIds: string[] = []): Promise<string> {
  const response = await api.post("/api/v1/collections", { data: { name, visibility } });
  expect(response.ok(), `create ${name}`).toBe(true);
  const { id }: { id: string } = await response.json();
  for (const recipeId of recipeIds) expect((await api.put(`/api/v1/collections/${id}/recipes/${recipeId}`)).ok(), `fill ${name}`).toBe(true);
  return id;
}

test("make the first collection, then select collections and the recipes in one", async ({ page }) => {
  test.setTimeout(120_000);
  const admin = await adminApi();
  await createUser(admin, rike);
  const publicOne = await createCollection(admin, "Adas picnic", "public");
  const api = await signedInApi(rike.email, rike.password);
  const visibilities = async () => {
    const { items }: { items: { name: string; visibility: string }[] } = await (await api.get("/api/v1/collections")).json();
    return Object.fromEntries(items.map(({ name, visibility }) => [name, visibility]));
  };

  await signInThroughUi(page, rike.email, rike.password);

  await test.step("without any, the page offers the first one, and no longer once there is one", async () => {
    await page.goto("/?view=collections");
    await expect(page.getByRole("heading", { name: "No collections yet" })).toBeVisible();
    await page.getByRole("button", { name: "New collection" }).tap();
    await page.getByLabel("Name", { exact: true }).fill("Rikes first");
    await page.getByRole("button", { name: "Create", exact: true }).tap();
    await expect(page.getByRole("heading", { name: "Rikes first" })).toBeVisible();
    await page.goto("/?view=collections");
    await expect(link(page, "Rikes first")).toBeVisible();
    await expect(page.getByRole("button", { name: "New collection" })).toHaveCount(0);
  });

  const recipes: string[] = [];
  for (const title of ["Picked salad", "Picked soup", "Picked bread"]) recipes.push(await createRecipe(api, { title }));
  const dinners = await createCollection(api, "Rikes dinners", "private", recipes);
  expect((await api.put(`/api/v1/collections/${publicOne}/save`)).ok(), "save Ada's").toBe(true);
  await page.reload();

  await test.step("holding one selects it and opens nothing, and the back button ends it", async () => {
    await longPress(page, link(page, "Rikes dinners"));
    await expect(count(page, 1)).toBeVisible();
    await expect(page).toHaveURL(/view=collections/);
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeHidden();
    await page.goBack();
    await expect(searchField(page)).toBeVisible();
  });

  await test.step("who can see them changes for one's own, with undo", async () => {
    await longPress(page, link(page, "Rikes dinners"));
    await page.getByText("Rikes first").tap();
    await page.getByText("Adas picnic").tap();
    await expect(count(page, 3)).toBeVisible();
    await page.getByRole("button", { name: "Visibility" }).tap();
    await page.getByRole("option", { name: /^Public/ }).tap();
    await expect(page.getByText("Visibility of 2 collections changed")).toBeVisible();
    expect(await visibilities()).toEqual({ "Rikes dinners": "public", "Rikes first": "public", "Adas picnic": "public" });
    await page.getByRole("button", { name: "Undo" }).tap();
    await expect.poll(visibilities).toEqual({ "Rikes dinners": "private", "Rikes first": "private", "Adas picnic": "public" });
  });

  await test.step("deleting deletes one's own, and only unsaves the other", async () => {
    await longPress(page, link(page, "Rikes first"));
    await page.getByText("Adas picnic").tap();
    await page.getByRole("button", { name: "Delete" }).tap();
    const dialog = page.getByRole("alertdialog", { name: "Delete 1 collection?" });
    await expect(dialog.getByText(/“Adas picnic” is by Ada and only leaves your saved collections/)).toBeVisible();
    await dialog.getByRole("button", { name: "Delete" }).tap();
    await expect(page.getByText("1 collection deleted")).toBeVisible();
    await expect(link(page, "Rikes first")).toHaveCount(0);
    expect(await visibilities()).toEqual({ "Rikes dinners": "private" });
    expect((await admin.get(`/api/v1/collections/${publicOne}`)).ok()).toBe(true);
  });

  await test.step("on its page a held recipe is selected, and taken out and put back in its place", async () => {
    await link(page, "Rikes dinners").tap();
    const titles = page.locator("li .row-title");
    await expect(titles).toHaveText(["Picked salad", "Picked soup", "Picked bread"]);
    const list = page.getByRole("region", { name: "Recipes in this collection" }).getByRole("list");
    const listBefore = await list.boundingBox();
    await longPress(page, link(page, "Picked soup"));
    await expect(count(page, 1)).toBeVisible();
    // The header of the selection takes exactly the place of "Add recipes" and does not cover the list's border
    const listNow = await list.boundingBox();
    expect(listNow!.y).toBe(listBefore!.y);
    const header = await page.locator(".selection-header").boundingBox();
    expect(header!.y + header!.height).toBeLessThan(listNow!.y - 2);
    await expect(page.getByRole("checkbox", { name: /Picked soup/ })).toBeChecked();
    await expect(page).toHaveURL(new RegExp(`/collections/${dinners}`));
    await page.getByRole("button", { name: "Remove", exact: true }).tap();
    await expect(page.getByText("1 recipe removed from the collection")).toBeVisible();
    await expect(titles).toHaveText(["Picked salad", "Picked bread"]);
    await page.getByRole("button", { name: "Undo" }).tap();
    await expect(titles).toHaveText(["Picked salad", "Picked soup", "Picked bread"]);
  });

  await test.step("in edit mode the handle is narrow, as high as its row, and drags instead of selecting", async () => {
    await page.getByRole("button", { name: "Edit collection" }).tap();
    const handle = await page.getByRole("button", { name: "Drag to reorder Picked bread", exact: true }).boundingBox();
    expect(handle!.width).toBeLessThanOrEqual(36);
    expect(handle!.height).toBeGreaterThanOrEqual(64);
    await dragHandleTo(page, page.getByRole("button", { name: "Drag to reorder Picked bread", exact: true }), page.locator("li").filter({ hasText: "Picked salad" }));
    await expect(page.locator("li .row-title")).toHaveText(["Picked bread", "Picked salad", "Picked soup"]);
    await expect(count(page, 1)).toHaveCount(0);
  });
  await Promise.all([api.dispose(), admin.dispose()]);
});
