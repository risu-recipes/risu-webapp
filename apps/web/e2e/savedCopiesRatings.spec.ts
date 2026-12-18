import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe, createUser } from "./support/api";
import { signInThroughUi } from "./support/ui";

const bea = { name: "Bea", email: "bea@example.com", password: "lentil-stew-2027" };

async function makePrivate(api: APIRequestContext, id: string): Promise<void> {
  const recipe = await (await api.get(`/api/v1/recipes/${id}`)).json();
  const response = await api.put(`/api/v1/recipes/${id}`, { data: { ...recipe, visibility: "private" } });
  expect(response.ok(), "make the recipe private").toBe(true);
}

// Builds on the instance and the administrator the flow spec sets up
test("save, rate, copy and report recipes of others, ask for one that went private, and see one that was deleted", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");
  test.setTimeout(120_000);

  const api = await adminApi();
  await createUser(api, bea);
  const ramenId = await createRecipe(api, { title: "Ramen saved e2e", visibility: "public" });
  const stewId = await createRecipe(api, { title: "Stew rated e2e", visibility: "public" });
  const soupId = await createRecipe(api, { title: "Soup reported e2e", visibility: "public" });

  await signInThroughUi(page, bea.email, bea.password);

  await test.step("saving a recipe of someone else lists it under Saved", async () => {
    await page.goto(`/recipe/${ramenId}`);
    await expect(page.getByRole("heading", { name: "Ramen saved e2e" })).toBeVisible();
    await expect(page.getByText(`by ${admin.name}`)).toBeVisible();
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page.getByRole("button", { name: "Remove from saved" })).toBeVisible();

    await page.goto("/");
    await page.getByRole("radio", { name: "Saved" }).click();
    await expect(page).toHaveURL(/source=saved/);
    await expect(page.getByRole("link", { name: /Ramen saved e2e/ })).toBeVisible();
    await expect(page.getByRole("link", { name: `by ${admin.name}` }).first()).toBeVisible();
    await page.getByRole("radio", { name: "Mine" }).click();
    await expect(page.getByRole("link", { name: /Ramen saved e2e/ })).toHaveCount(0);
  });

  await test.step("a rating shows in the community average, and tapping it again removes it", async () => {
    await page.goto(`/recipe/${stewId}`);
    await expect(page.getByRole("heading", { name: "Stew rated e2e" })).toBeVisible();
    await page.getByRole("button", { name: "4 stars" }).click();
    await expect(page.getByText("★ 4.0")).toBeVisible();
    await expect(page.getByRole("button", { name: "4 stars" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "4 stars" }).click();
    await expect(page.getByRole("button", { name: "4 stars" })).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: "2 stars" }).click();
    await expect(page.getByText("★ 2.0")).toBeVisible();
  });

  await test.step("a copy is private, editable and says what it is based on", async () => {
    await page.goto(`/recipe/${ramenId}`);
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("option", { name: /Make an editable copy/ }).click();
    await expect(page).not.toHaveURL(new RegExp(`${ramenId}$`));
    await expect(page.getByText(`Based on Ramen saved e2e by ${admin.name}`)).toBeVisible();
    await expect(page.getByRole("link", { name: "Ramen saved e2e" })).toHaveAttribute("href", `/recipe/${ramenId}`);
    await expect(page.getByRole("link", { name: admin.name, exact: true })).toHaveAttribute("href", /^\/u\/[a-z0-9_-]+$/);
    await expect(page.getByRole("button", { name: "Edit recipe" })).toBeVisible();
    await expect(page.getByText("Private", { exact: true })).toBeVisible();
  });

  await test.step("a report reaches the admins", async () => {
    await page.goto(`/recipe/${soupId}`);
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("option", { name: "Report recipe" }).click();
    await page.getByText("Offensive content").click();
    await page.getByRole("textbox", { name: /Tell the admins more/ }).fill("Not a soup");
    await page.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Report sent. Thank you.")).toBeVisible();

    const reports = await (await api.get("/api/v1/admin/reports")).json();
    expect(reports.items.map((report: { targetId: string }) => report.targetId)).toContain(soupId);
  });

  await test.step("a saved recipe that went private is a stub, and the owner can be asked for it", async () => {
    await makePrivate(api, ramenId);
    await page.goto("/");
    await page.getByRole("radio", { name: "Saved" }).click();
    await expect(page).toHaveURL(/source=saved/);
    await page.getByRole("link", { name: /Ramen saved e2e.*No longer available/ }).click();
    await expect(page.getByRole("heading", { name: "This recipe is no longer available" })).toBeVisible();
    await page.getByRole("button", { name: `Ask ${admin.name} to make it public again` }).click();
    await expect(page.getByRole("button", { name: "Request sent" })).toBeDisabled();

    await page.reload();
    await expect(page.getByRole("button", { name: "Request sent" })).toBeDisabled();
  });

  await test.step("removing it from the saved ones takes it off the list", async () => {
    await page.getByRole("button", { name: "Remove from saved" }).click();
    await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
    await page.getByRole("radio", { name: "Saved" }).click();
    await expect(page).toHaveURL(/source=saved/);
    await expect(page.getByRole("link", { name: /Ramen saved e2e/ })).toHaveCount(0);
  });

  await test.step("a saved recipe its owner deleted says so and cannot be asked back", async () => {
    await page.goto(`/recipe/${stewId}`);
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page.getByRole("button", { name: "Remove from saved" })).toBeVisible();
    expect((await api.delete(`/api/v1/recipes/${stewId}`)).ok(), "delete the recipe").toBe(true);

    await page.goto("/?source=saved");
    await page.getByRole("link", { name: /Stew rated e2e.*Deleted/ }).click();
    await expect(page.getByRole("heading", { name: "This recipe was deleted" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Ask .* to make it public again/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Remove from saved" })).toBeVisible();
  });

  await api.dispose();
});
