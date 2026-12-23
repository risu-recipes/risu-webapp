import { devices, expect, test } from "@playwright/test";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { E2E_BASE_URL } from "./support/e2eEnv";
import { signInThroughUi } from "./support/ui";

const hanna = { name: "Hanna", email: "hanna@example.com", password: "lemon-tart-2027" };
const ivo = { name: "Ivo", email: "ivo@example.com", password: "plum-cake-2027" };

// Builds on the instance and the administrator the flow spec sets up
test("two people share a household: create, invite by link, join with confirmation, share the list, leave, invite by searching a name; open a profile from a recipe", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");
  test.setTimeout(150_000);

  const admin = await adminApi();
  await createUser(admin, hanna);
  await createUser(admin, ivo);
  await admin.dispose();
  const hannaApi = await signedInApi(hanna.email, hanna.password);
  const recipeId = await createRecipe(hannaApi, { title: "Aubergine curry", visibility: "public" });

  await signInThroughUi(page, hanna.email, hanna.password);

  await test.step("without a household there is an offer to start one", async () => {
    await page.goto("/settings");
    await page.getByRole("option", { name: "Household" }).click();
    await expect(page.getByText("What a household shares")).toBeVisible();
    await expect(page.getByText(/Your own plan and list are hidden and come back when you leave/)).toBeVisible();
  });

  await test.step("creating one makes the person its manager", async () => {
    await page.getByLabel("Household name").fill("Casa");
    await page.getByRole("button", { name: "Create a household" }).click();
    await expect(page.getByRole("heading", { name: "Casa" })).toBeVisible();
    await expect(page.getByText("1 member", { exact: true })).toBeVisible();
    await expect(page.getByText("manager", { exact: true })).toBeVisible();
  });

  await test.step("the shopping list is the household's now", async () => {
    await page.goto("/shopping-list");
    await expect(page.getByRole("heading", { name: "Casa shopping list" })).toBeVisible();
    await page.getByRole("textbox", { name: "Add an item" }).fill("oat milk");
    await page.getByRole("textbox", { name: "Add an item" }).press("Enter");
    await expect(page.getByRole("checkbox", { name: /oat milk/ })).toBeVisible();
  });

  let link = "";
  await test.step("an invite link is made and shown once", async () => {
    await page.goto("/settings/household");
    await page.getByRole("button", { name: "Invite member" }).click();
    await page.getByRole("button", { name: "Create invite link" }).click();
    const field = page.getByRole("group", { name: "Invite link" });
    await expect(field).toBeVisible();
    link = (await field.locator("output").textContent()) ?? "";
    expect(link).toContain("/household/join?token=");
  });

  const ivoContext = await browser.newContext({ ...devices["Pixel 7"], baseURL: E2E_BASE_URL });
  const ivoPage = await ivoContext.newPage();

  await test.step("the second person opens the link, reads what is shared and confirms", async () => {
    await signInThroughUi(ivoPage, ivo.email, ivo.password);
    await ivoPage.goto(link);
    await expect(ivoPage.getByRole("heading", { name: "Join Hanna's household \"Casa\"?" })).toBeVisible();
    await expect(ivoPage.getByText(/Recipes you set to Household become visible/)).toBeVisible();
    await expect(ivoPage.getByText(/Your own plan and list are hidden and come back when you leave/)).toBeVisible();
    await ivoPage.getByRole("button", { name: "Join household" }).click();
    await expect(ivoPage).toHaveURL(/\/settings\/household$/);
    await expect(ivoPage.getByText("2 members")).toBeVisible();
    await expect(ivoPage.getByText("Only the manager can invite or remove members.")).toBeVisible();
  });

  await test.step("the manager sees the new member without reloading", async () => {
    await expect(page.getByText("2 members")).toBeVisible();
    await expect(page.getByText("Ivo")).toBeVisible();
  });

  await test.step("both see the shared list and each other's changes", async () => {
    await ivoPage.goto("/shopping-list");
    await expect(ivoPage.getByRole("heading", { name: "Casa shopping list" })).toBeVisible();
    await expect(ivoPage.getByRole("checkbox", { name: /oat milk/ })).toBeVisible();
    // Hanna's live connection is held back until Ivo saved his change, so it comes after her list loaded
    // but before her connection listens. Under load that happened by chance and the change never showed.
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/v1/live", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/shopping-list");
    await expect(page.getByRole("checkbox", { name: /oat milk/ })).toBeVisible();
    await ivoPage.getByRole("textbox", { name: "Add an item" }).fill("flour");
    await ivoPage.getByRole("textbox", { name: "Add an item" }).press("Enter");
    await expect(ivoPage.getByRole("checkbox", { name: /flour/ })).toBeVisible();
    release();
    await expect(page.getByRole("checkbox", { name: /flour/ })).toBeVisible();
    await page.unroute("**/api/v1/live");
    await page.getByRole("textbox", { name: "Add an item" }).fill("butter");
    await page.getByRole("textbox", { name: "Add an item" }).press("Enter");
    await expect(ivoPage.getByRole("checkbox", { name: /butter/ })).toBeVisible();
  });

  await test.step("a link works once", async () => {
    await ivoPage.goto(link);
    await expect(ivoPage.getByText("This invite is not valid")).toBeVisible();
    await page.goto(link);
    await expect(page.getByText("This invite is not valid")).toBeVisible();
  });

  await test.step("leaving goes back to the own, empty list", async () => {
    await ivoPage.goto("/settings/household");
    await ivoPage.getByRole("button", { name: "Leave household" }).click();
    await expect(ivoPage.getByText("Your own meal plan and shopping list come back. Your recipes stay yours.")).toBeVisible();
    await ivoPage.getByRole("button", { name: "Leave", exact: true }).click();
    await expect(ivoPage.getByText("What a household shares")).toBeVisible();
    await ivoPage.goto("/shopping-list");
    await expect(ivoPage.getByRole("heading", { name: "Shopping list", exact: true })).toBeVisible();
    await expect(ivoPage.getByRole("checkbox", { name: /oat milk/ })).toHaveCount(0);
  });

  await test.step("the manager finds the person by part of the name, invites them and sees the invite pending", async () => {
    await page.goto("/settings/household");
    await expect(page.getByText("1 member", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Invite member" }).click();
    const field = page.getByLabel("Invite by username");
    await field.fill("zzq");
    await expect(page.getByText("Nobody found")).toBeVisible();
    await field.fill("VO");
    const results = page.getByRole("list", { name: "People found" });
    await expect(results.getByText("@ivo")).toBeVisible();
    await results.getByRole("button", { name: "Invite Ivo" }).click();
    await expect(field).toHaveValue("");
    const pending = page.locator("section", { has: page.getByText("Pending invites") });
    await expect(pending.getByText("Ivo", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
  });

  await test.step("the invited person accepts from the notification after confirming", async () => {
    await ivoPage.goto("/notifications");
    await expect(ivoPage.getByText("Hanna invited you to the household Casa")).toBeVisible();
    await ivoPage.getByRole("button", { name: "Accept" }).click();
    await ivoPage.getByRole("button", { name: "Join household" }).click();
    await ivoPage.goto("/settings/household");
    await expect(ivoPage.getByText("2 members")).toBeVisible();
    await expect(page.getByText("2 members")).toBeVisible();
    await ivoPage.getByRole("button", { name: "Leave household" }).click();
    await ivoPage.getByRole("button", { name: "Leave", exact: true }).click();
    await expect(ivoPage.getByText("What a household shares")).toBeVisible();
  });

  await test.step("the manager is alone again and may leave: the household goes with them", async () => {
    await page.goto("/settings/household");
    await expect(page.getByText("1 member", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Leave household" }).click();
    await expect(page.getByText(/the household is deleted together with its shopping list/)).toBeVisible();
    await page.getByRole("button", { name: "Leave", exact: true }).click();
    await expect(page.getByText("What a household shares")).toBeVisible();
    await expect(page.getByText(/Your own plan and list are hidden and come back when you leave/)).toBeVisible();
  });

  await test.step("a profile opens from the owner of a recipe, at the username", async () => {
    await ivoPage.goto(`/recipe/${recipeId}`);
    await ivoPage.getByRole("link", { name: /by Hanna/ }).click();
    // The API sign-up chose no username, so it was made from the name
    await expect(ivoPage).toHaveURL(/\/u\/hanna$/);
    await expect(ivoPage.getByRole("heading", { name: "Hanna", exact: true })).toBeVisible();
    await expect(ivoPage.getByRole("heading", { name: "@hanna" })).toBeVisible();
    await expect(ivoPage.getByText(/1 public recipe/)).toBeVisible();
    await ivoPage.getByRole("link", { name: /Aubergine curry/ }).click();
    await expect(ivoPage).toHaveURL(new RegExp(`/recipe/${recipeId}$`));
  });

  await ivoContext.close();
  await hannaApi.dispose();
});
