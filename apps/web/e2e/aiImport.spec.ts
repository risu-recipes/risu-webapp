import type { AiServer } from "./support/aiServer";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { aiRecipe, startAiServer } from "./support/aiServer";
import { adminApi } from "./support/api";
import { E2E_FIXTURE_PORT } from "./support/e2eEnv";
import { solidPng } from "./support/png";
import { chooseHowToAdd, signInThroughUi } from "./support/ui";

let ai: AiServer;

test.beforeAll(async () => {
  ai = await startAiServer(E2E_FIXTURE_PORT);
});

test.afterAll(async () => {
  await (await adminApi()).delete("/api/v1/admin/ai");
  await ai.close();
});

test("an admin turns AI on, and a photo becomes a recipe", async ({ page }) => {
  const api = await adminApi();
  await signInThroughUi(page, admin.email, admin.password);

  await test.step("without a key, the page has the instructions for an own AI chat", async () => {
    await chooseHowToAdd(page, "Import with AI");
    await expect(page).toHaveURL(/\/add-recipe\/ai$/);
    await expect(page.getByRole("button", { name: "Copy instructions" })).toBeVisible();
  });

  await test.step("the admin sets up an own server", async () => {
    await page.goto("/admin");
    await page.getByRole("option", { name: /AI assistant/ }).click();
    await page.getByRole("button", { name: /Provider/ }).click();
    await page.getByRole("option", { name: "Own address" }).click();
    await page.getByRole("textbox", { name: "Address" }).fill(ai.address);
    await page.getByRole("button", { name: /Model/ }).click();
    await page.getByRole("option", { name: "test-model" }).click();
    await page.getByRole("button", { name: "Test and turn on" }).click();
    await expect(page.getByRole("button", { name: "Remove key" })).toBeVisible();
    await expect(page.getByRole("switch", { name: "AI assistant" })).toBeChecked();
  });

  await test.step("a photo is read into the editor and saved", async () => {
    ai.answers.push({ recipe: null, problem: "The photo is too blurry.", estimated: [] }, { recipe: aiRecipe, problem: "", estimated: ["times"] });
    await page.goto("/add-recipe/ai");
    await page.locator("input[multiple]").setInputFiles({ name: "page.png", mimeType: "image/png", buffer: solidPng() });
    await expect(page.getByRole("img", { name: "Page 1" })).toBeVisible();
    await page.getByRole("button", { name: "Create recipe" }).click();
    await expect(page.getByText("The photo is too blurry.")).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByRole("button", { name: "Create recipe" }).click();
    await expect(page.getByLabel("Title")).toHaveValue(aiRecipe.title);
    await expect(page.getByText(/Estimated by AI/)).toBeVisible();
    expect(ai.questions.at(-1)).toContain("data:image/jpeg;base64,");
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect(page.getByRole("heading", { name: aiRecipe.title })).toBeVisible();
    await expect(page.getByText("Brown lentils")).toBeVisible();
    await api.delete(`/api/v1/recipes/${new URL(page.url()).pathname.split("/")[2]}`);
  });

  await test.step("both answers count for the month", async () => {
    await page.goto("/admin/ai");
    await expect(page.getByRole("listitem").filter({ hasText: "2" })).toBeVisible();
  });
});
