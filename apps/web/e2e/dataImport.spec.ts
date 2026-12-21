import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";
import { devices, expect, test } from "@playwright/test";
import { addFirstStepPicture, adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { E2E_BASE_URL } from "./support/e2eEnv";
import { solidPng } from "./support/png";
import { signInThroughUi } from "./support/ui";
import { unzipEntries } from "./support/zip";

const imke = { name: "Imke", email: "imke-import@example.com", password: "lentil-soup-2027" };
const jorik = { name: "Jorik", email: "jorik-import@example.com", password: "barley-bread-2027" };

test("a user moves their recipes with pictures to another account through the export and the import", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const adminSession = await adminApi();
  await createUser(adminSession, imke);
  await createUser(adminSession, jorik);
  await adminSession.dispose();
  const imkeApi = await signedInApi(imke.email, imke.password);
  const recipeId = await createRecipe(imkeApi, { title: "Moving lentil soup", visibility: "public" });
  await addFirstStepPicture(imkeApi, recipeId, solidPng(64));
  expect((await imkeApi.put(`/api/v1/recipes/${recipeId}/cover`, { data: solidPng(64), headers: { "Content-Type": "image/png" } })).ok()).toBe(true);
  await imkeApi.dispose();

  let exportPath = "";
  await test.step("Imke's export downloads as a zip with her recipe and its pictures", async () => {
    await signInThroughUi(page, imke.email, imke.password);
    await page.goto("/settings/data");
    await expect(page.getByText(/A zip file with your recipes and their pictures/)).toBeVisible();
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^risu-export-[\w-]+-\d{4}-\d{2}-\d{2}\.zip$/);
    exportPath = (await download.path()) ?? "";
    const entries = unzipEntries(await readFile(exportPath));
    expect([...entries.keys()].filter((name) => name.startsWith("pictures/recipes/"))).toHaveLength(2);
    expect(JSON.parse(entries.get("export.json")!.toString("utf8")).recipes.map((recipe: { title: string }) => recipe.title)).toEqual(["Moving lentil soup"]);
  });

  const jorikContext = await browser.newContext({ ...devices["Pixel 7"], baseURL: E2E_BASE_URL });
  const jorikPage = await jorikContext.newPage();
  await signInThroughUi(jorikPage, jorik.email, jorik.password);

  await test.step("a file of another kind is refused with the formats the import reads", async () => {
    await jorikPage.goto("/settings/data");
    await jorikPage.getByRole("option", { name: /Import from a file/ }).click();
    await expect(jorikPage.getByRole("heading", { name: "Import from a file" })).toBeVisible();
    await jorikPage.locator("input[type=file]").setInputFiles({ name: "my-recipes.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7 not a recipe") });
    await expect(jorikPage.getByText("This file can't be imported")).toBeVisible();
    await expect(jorikPage.getByText(/Choose one of these: Risu export \(\.zip\).*Files up to 500 MB\./)).toBeVisible();
  });

  await test.step("Jorik imports Imke's export and reads the summary", async () => {
    await jorikPage.locator("input[type=file]").first().setInputFiles(exportPath);
    await expect(jorikPage.getByText(/^Risu export of Imke/)).toBeVisible();
    await expect(jorikPage.getByText("1 recipe with 2 pictures, its labels and categories")).toBeVisible();
    await jorikPage.getByRole("button", { name: "Import 1 recipe" }).click();
    await expect(jorikPage.getByRole("heading", { name: "1 recipe imported" })).toBeVisible({ timeout: 30_000 });
    await expect(jorikPage.getByText("1 recipe with 2 pictures")).toBeVisible();
  });

  await test.step("the recipe is Jorik's own now, and private", async () => {
    await jorikPage.getByRole("button", { name: "My recipes" }).click();
    await jorikPage.getByRole("link", { name: /Moving lentil soup/ }).first().click();
    await expect(jorikPage.getByRole("heading", { name: "Moving lentil soup" })).toBeVisible();
    const jorikApi = await signedInApi(jorik.email, jorik.password);
    const mine = (await (await jorikApi.get("/api/v1/recipes")).json()).items as { title: string; visibility: string; hasCover: boolean }[];
    expect(mine).toEqual([expect.objectContaining({ title: "Moving lentil soup", visibility: "private", hasCover: true })]);
    await jorikApi.dispose();
  });
  await jorikContext.close();
});
