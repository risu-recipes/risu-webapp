import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { addFirstStepPicture, adminApi, createRecipe } from "./support/api";
import { solidPng } from "./support/png";
import { signInThroughUi } from "./support/ui";

// Builds on the instance and the administrator the flow spec sets up
test("share a private recipe with a link, read it logged out with its step picture, copy it again, then revoke it", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);

  const api = await adminApi();
  const recipeId = await createRecipe(api, { title: "Shared plum cake" });
  await addFirstStepPicture(api, recipeId, solidPng());

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto(`/recipe/${recipeId}`);

  const url = await test.step("create a link from the actions sheet and copy it", async () => {
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("option", { name: /Share link/ }).click();
    await page.getByRole("button", { name: "Create link" }).click();
    const created = page.getByRole("region", { name: "Your new link" });
    const shown = (await created.locator("output").textContent()) ?? "";
    expect(shown).toMatch(/\/s\/[\w-]+$/);
    await created.getByRole("button", { name: "Copy" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shown);
    await expect(page.getByRole("list", { name: "Links of this recipe" })).toBeVisible();
    return shown;
  });

  const visitor = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const visitorPage = await visitor.newPage();

  await test.step("someone without an account reads the recipe and sees the step picture", async () => {
    await visitorPage.goto(url);
    await expect(visitorPage.getByRole("heading", { name: "Shared plum cake" })).toBeVisible();
    await expect(visitorPage.getByText(`Shared by ${admin.name}`)).toBeVisible();
    await visitorPage.getByRole("tab", { name: /Steps/ }).click();
    await expect(visitorPage.getByText("Mix everything.")).toBeVisible();
    const picture = visitorPage.locator("img[src*=\"/images/steps/\"]");
    await expect(picture).toBeVisible();
    await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  });

  await test.step("the same visitor cooks it step by step and closes back to the shared page", async () => {
    await visitorPage.getByRole("button", { name: "Continue in cooking mode" }).click();
    await expect(visitorPage).toHaveURL(/\/s\/[\w-]+\/cook$/);
    await expect(visitorPage.getByText("Step 1 of 1")).toBeVisible();
    await expect(visitorPage.getByRole("heading", { name: "Mix everything." })).toBeVisible();
    const picture = visitorPage.locator("img[src*=\"/images/steps/\"]");
    await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await visitorPage.getByRole("button", { name: "Finish" }).click();
    await expect(visitorPage.getByRole("heading", { name: "Last step done" })).toBeVisible();
    await expect(visitorPage.getByRole("button", { name: "Cooked it" })).toHaveCount(0);
    await visitorPage.getByRole("button", { name: "Close" }).click();
    await expect(visitorPage).toHaveURL(/\/s\/[\w-]+\?tab=steps$/);
    await expect(visitorPage.getByRole("heading", { name: "Shared plum cake" })).toBeVisible();
  });

  await test.step("the link is listed in the settings, copied again there, and revoking it there kills it", async () => {
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await page.goto("/settings");
    await page.getByRole("option", { name: "Shared links" }).click();
    await expect(page.getByText("Shared plum cake")).toBeVisible();
    await page.getByRole("button", { name: "Copy the link of Shared plum cake" }).click();
    await expect(page.getByText("Link copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
    await page.getByRole("button", { name: "Revoke the link of Shared plum cake" }).click();
    await page.getByRole("alertdialog", { name: "Revoke the link of Shared plum cake?" }).getByRole("button", { name: "Revoke" }).click();
    await expect(page.getByText(/You have not shared a recipe/)).toBeVisible();

    await visitorPage.reload();
    await expect(visitorPage.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
    await expect(visitorPage.getByText("Shared plum cake")).toHaveCount(0);
  });

  await test.step("a link revoked from the recipe's sheet works the same", async () => {
    await page.goto(`/recipe/${recipeId}`);
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("option", { name: /Share link/ }).click();
    await page.getByRole("button", { name: "Create link" }).click();
    const second = (await page.getByRole("region", { name: "Your new link" }).locator("output").textContent()) ?? "";
    await visitorPage.goto(second);
    await expect(visitorPage.getByRole("heading", { name: "Shared plum cake" })).toBeVisible();
    await page.getByRole("button", { name: "Revoke", exact: true }).click();
    await page.getByRole("alertdialog", { name: "Revoke this link?" }).getByRole("button", { name: "Revoke", exact: true }).click();
    await expect(page.getByText("No links yet.")).toBeVisible();
    await visitorPage.reload();
    await expect(visitorPage.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  });

  await visitor.close();
});
