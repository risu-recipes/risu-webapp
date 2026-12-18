import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { signInThroughUi } from "./support/ui";

interface Named {
  id: string;
  name?: string;
  text?: string;
}

// Builds on the instance and the administrator the flow spec sets up
test("the admin creates, edits and deletes a category", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  test.setTimeout(120_000);

  await signInThroughUi(page, admin.email, admin.password);

  await test.step("the admin overview leads to the categories, and the old address too", async () => {
    await page.goto("/admin");
    await page.getByRole("option", { name: /Categories/ }).click();
    await expect(page).toHaveURL(/\/admin\/categories$/);
    await page.goto("/categories");
    await expect(page).toHaveURL(/\/admin\/categories$/);
  });

  await test.step("a new category with an icon and a colour", async () => {
    await page.getByRole("button", { name: "New category" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Name").fill("Spec soups");
    await sheet.getByRole("radio", { name: "Fruit" }).click();
    await sheet.getByRole("option", { name: "Blue" }).click();
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("option", { name: /Spec soups/ })).toBeVisible();
    await expect(page.getByRole("option", { name: /Spec soups/ })).toContainText("0 recipes");
  });

  const api = await adminApi();
  const list = (await (await api.get("/api/v1/categories")).json()) as Named[];
  const categoryId = list.find((category) => category.name === "Spec soups")?.id ?? "";
  expect(categoryId).not.toBe("");
  expect((await (await api.get("/api/v1/categories")).json()).find((category: Named) => category.id === categoryId)).toMatchObject({ icon: "fruit", tint: "snack" });
  const recipeId = await createRecipe(api, { title: "Uses spec soups", categoryIds: [categoryId] });

  await test.step("the sheet renames it, and the count follows the recipes", async () => {
    await page.reload();
    await expect(page.getByRole("option", { name: /Spec soups/ })).toContainText("1 recipe");
    await page.getByRole("option", { name: /Spec soups/ }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Name").fill("Spec stews");
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("option", { name: /Spec stews/ })).toBeVisible();
    await expect(page.getByRole("option", { name: /Spec soups/ })).toHaveCount(0);
  });

  await test.step("deleting asks first and says how many recipes lose the category", async () => {
    await page.getByRole("option", { name: /Spec stews/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm.getByText("1 recipe uses it. It will be removed from it; the recipe stays.")).toBeVisible();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("option", { name: /Spec stews/ })).toBeVisible();

    await page.getByRole("option", { name: /Spec stews/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("option", { name: /Spec stews/ })).toHaveCount(0);
    const recipe = await (await api.get(`/api/v1/recipes/${recipeId}`)).json();
    expect(recipe.categoryIds).toEqual([]);
  });
  await api.dispose();
});

test("the admin creates, edits and deletes a label, listed alphabetically", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  test.setTimeout(120_000);

  const api = await adminApi();
  const labelTexts = async () => ((await (await api.get("/api/v1/labels")).json()) as Named[]).map((label) => label.text);

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin");
  await page.getByRole("option", { name: /Labels/ }).click();
  await expect(page).toHaveURL(/\/admin\/labels$/);
  const before = await labelTexts();
  const labelList = page.getByRole("listbox", { name: "Labels" });
  const alphabetical = (texts: Array<string | undefined>) => texts.map((text) => text ?? "").sort(new Intl.Collator("en-GB", { sensitivity: "base", numeric: true }).compare);

  await test.step("a new label with a text, a colour and an icon, previewed as it will look", async () => {
    await page.getByRole("button", { name: "New label" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Text").fill("Spec quick");
    await sheet.getByRole("radio", { name: "Heart" }).click();
    await sheet.getByRole("option", { name: "Sky" }).click();
    await expect(sheet.getByText("As shown on recipe cards")).toBeVisible();
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("option", { name: /Spec quick/ })).toBeVisible();
    expect(await labelTexts()).toContain("Spec quick");
    await expect(labelList.getByRole("option")).toHaveText(alphabetical([...before, "Spec quick"]));
  });

  await test.step("the list shows it like the category list, without move buttons", async () => {
    const row = page.getByRole("option", { name: /Spec quick/ });
    await expect(row.getByRole("img", { name: "Edit Spec quick" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Move/ })).toHaveCount(0);
  });

  await test.step("renaming it moves it to its new place in the alphabet", async () => {
    await page.getByRole("option", { name: /Spec quick/ }).click();
    await page.getByRole("dialog").getByLabel("Text").fill("Aaa spec fast");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("option", { name: /Aaa spec fast/ })).toBeVisible();
    await expect(labelList.getByRole("option")).toHaveText(alphabetical([...before, "Aaa spec fast"]));
  });

  await test.step("deleting asks first", async () => {
    await page.getByRole("option", { name: /Aaa spec fast/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("option", { name: /Aaa spec fast/ })).toHaveCount(0);
    expect(await labelTexts()).toEqual(before);
  });
  await api.dispose();
});
