import { expect, test } from "@playwright/test";
import { adminApi, createRecipe, patchSettings } from "./support/api";

test.describe("visitors", () => {
  test.afterAll(async () => {
    // The other specs expect the instance as the setup left it
    const api = await adminApi();
    await patchSettings(api, { publicContent: false });
    const { items } = (await (await api.get("/api/v1/recipes?scope=mine&pageSize=200")).json()) as { items: { id: string; title: string }[] };
    for (const recipe of items.filter((item) => item.title === "Visitor soup")) await api.delete(`/api/v1/recipes/${recipe.id}`);
    await api.dispose();
  });

  test("see only Discover and Settings when the instance shows public content", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
    const api = await adminApi();
    await patchSettings(api, { publicContent: true });
    await createRecipe(api, { title: "Visitor soup", visibility: "public" });
    await api.dispose();

    await page.goto("/");
    await test.step("Discover is the start page", async () => {
      await expect(page).toHaveURL(/\/discover$/);
      await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
      await expect(page.getByRole("link", { name: /Visitor soup/ })).toBeVisible();
      await expect(page.getByRole("button", { name: /^Save / })).toHaveCount(0);
    });

    const tabs = page.getByRole("navigation", { name: "Main" });
    await expect(tabs.getByRole("link")).toHaveText(["Discover", "Settings"]);
    await expect(page.getByRole("button", { name: "Add recipe" })).toHaveCount(0);

    await test.step("pages that need an account lead to the login and back", async () => {
      await page.goto("/shopping-list");
      await expect(page).toHaveURL(/\/login\?returnTo=%2Fshopping-list$/);
      await expect(page.getByRole("link", { name: "See recipes without an account" })).toBeVisible();
    });

    await test.step("settings offer log in, theme and language", async () => {
      await page.goto("/settings");
      await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
      await expect(page.getByRole("option", { name: /^Theme/ })).toBeVisible();
      await expect(page.getByRole("option", { name: /^Language/ })).toBeVisible();
      await expect(page.getByRole("option", { name: /^Units/ })).toHaveCount(0);
    });
  });

  test("only get the login when the instance keeps its content to itself", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
    const api = await adminApi();
    await patchSettings(api, { publicContent: false });
    await api.dispose();

    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("link", { name: "See recipes without an account" })).toHaveCount(0);

    await page.goto("/settings");
    await expect(page).toHaveURL(/\/login\?returnTo=%2Fsettings$/);
  });
});
