import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe, createUser, newApi, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const user = { name: "Ben", email: "ben@example.com", password: "tomato-soup-2027" };

const canSignIn = async () => {
  const api = await newApi();
  const response = await api.post("/api/auth/sign-in/email", { data: { email: user.email, password: user.password } });
  await api.dispose();
  return response.ok();
};

test("an admin suspends a user, who cannot sign in, and lifts it again", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const api = await adminApi();
  await createUser(api, user);
  await api.dispose();
  expect(await canSignIn()).toBe(true);

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin/users");
  await page.getByRole("searchbox", { name: "Search by name, username or email" }).fill("ben@");
  await page.getByRole("option", { name: /Ben/ }).click();
  await expect(page).toHaveURL(/\/admin\/users\/[^/?]+$/);
  await expect(page.getByRole("heading", { name: "User", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ben" })).toBeVisible();
  await expect(page.getByText("@ben · ben@example.com")).toBeVisible();

  await test.step("suspend with a reason", async () => {
    await page.getByRole("option", { name: "Suspend…" }).click();
    const sheet = page.getByRole("dialog", { name: "Suspend Ben" });
    await expect(sheet.getByText("Shown to Ben. They are logged out at once.")).toBeVisible();
    await sheet.getByLabel("Reason").fill("Left a spam comment");
    await sheet.getByRole("button", { name: "Suspend", exact: true }).click();
    await expect(page.getByRole("option", { name: /^Lift suspension/ })).toContainText("Reason: Left a spam comment");
    expect(await canSignIn()).toBe(false);
  });

  await test.step("the Suspended tab lists them, and going back from their page keeps the tab", async () => {
    await page.goBack();
    await expect(page.getByRole("radio", { name: /^Suspended/ })).not.toBeChecked();
    await page.getByRole("radio", { name: /^Suspended/ }).click();
    await expect(page).toHaveURL(/filter=suspended/);
    await page.getByRole("option", { name: /Ben/ }).click();
    await expect(page.getByRole("option", { name: /^Lift suspension/ })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/filter=suspended/);
    await expect(page.getByRole("radio", { name: /^Suspended/ })).toBeChecked();
    await expect(page.getByRole("option", { name: /Ben/ })).toBeVisible();
    await page.getByRole("radio", { name: /^All/ }).click();
    await page.getByRole("option", { name: /Ben/ }).click();
  });

  await test.step("lift the suspension", async () => {
    await page.getByRole("option", { name: /^Lift suspension/ }).click();
    await expect(page.getByRole("option", { name: "Suspend…" })).toBeVisible();
    expect(await canSignIn()).toBe(true);
  });

  await test.step("going back keeps the search", async () => {
    await page.goBack();
    await expect(page).toHaveURL(/q=ben%40/);
    await expect(page.getByRole("searchbox", { name: "Search by name, username or email" })).toHaveValue("ben@");
    await expect(page.getByRole("option", { name: /Ben/ })).toBeVisible();
  });

  await test.step("the own account has no suspend or delete", async () => {
    await page.goto("/admin/users");
    await page.getByRole("searchbox", { name: "Search by name, username or email" }).fill("ada@");
    await page.getByRole("option", { name: /Ada/ }).click();
    await expect(page.getByRole("heading", { name: "Ada" })).toBeVisible();
    await expect(page.getByText(/This is your own account/)).toBeVisible();
    await expect(page.getByRole("option", { name: /Suspend/ })).toHaveCount(0);
    await expect(page.getByRole("option", { name: "Delete account…" })).toHaveCount(0);
  });
});

test("an admin makes a user an admin and back, and the access follows the role", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const rae = { name: "Rae", email: "rae@example.com", password: "tomato-soup-2027" };
  const api = await adminApi();
  await createUser(api, rae);
  // The admin area answers 403 to a user and 200 to an admin; a new sign-in reads the role fresh
  const adminAreaStatus = async () => {
    const own = await signedInApi(rae.email, rae.password);
    const status = (await own.get("/api/v1/admin/users")).status();
    await own.dispose();
    return status;
  };
  expect(await adminAreaStatus()).toBe(403);

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin/users");
  await page.getByRole("searchbox", { name: "Search by name, username or email" }).fill("rae@");
  await page.getByRole("option", { name: /Rae/ }).click();
  const role = page.getByRole("radiogroup", { name: "Role" });

  await test.step("making the user an admin gives the access", async () => {
    await expect(role.getByRole("radio", { name: "User" })).toBeChecked();
    await role.getByRole("radio", { name: "Admin" }).click();
    await expect(page.getByText("Role changed")).toBeVisible();
    await expect(role.getByRole("radio", { name: "Admin" })).toBeChecked();
    expect(await adminAreaStatus()).toBe(200);
  });

  await test.step("the list shows the new role after a reload, with the search kept", async () => {
    await page.goBack();
    await page.reload();
    await expect(page.getByRole("searchbox", { name: "Search by name, username or email" })).toHaveValue("rae@");
    await expect(page.getByRole("option", { name: /Rae/ })).toContainText("Admin");
  });

  await test.step("making the user a user again takes the access away", async () => {
    await page.getByRole("option", { name: /Rae/ }).click();
    await expect(page.getByRole("heading", { name: "Rae" })).toBeVisible();
    await role.getByRole("radio", { name: "User" }).click();
    await expect(role.getByRole("radio", { name: "User" })).toBeChecked();
    await expect.poll(adminAreaStatus).toBe(403);
  });
  await api.dispose();
});

test("an admin deletes a user: the account is gone, the private recipe with it and the public one stays as a deleted user's", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const sam = { name: "Sam", email: "sam@example.com", password: "tomato-soup-2027" };
  const api = await adminApi();
  await createUser(api, sam);
  const own = await signedInApi(sam.email, sam.password);
  const privateId = await createRecipe(own, { title: "Sam private stew" });
  const publicId = await createRecipe(own, { title: "Sam public stew", visibility: "public" });
  await own.dispose();

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin/users");
  await page.getByRole("searchbox", { name: "Search by name, username or email" }).fill("sam@");
  await page.getByRole("option", { name: /Sam/ }).click();

  await test.step("the delete button waits for the typed email address", async () => {
    await page.getByRole("option", { name: "Delete account…" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete Sam?" });
    const confirm = dialog.getByRole("button", { name: "Delete", exact: true });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("textbox").fill("sam@example");
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("textbox").fill(sam.email);
    await confirm.click();
    await expect(page.getByText("Account deleted")).toBeVisible();
  });

  await test.step("after the delete the list is shown again with the search", async () => {
    await expect(page).toHaveURL(/\/admin\/users\?q=sam%40/);
    await expect(page.getByRole("searchbox", { name: "Search by name, username or email" })).toHaveValue("sam@");
  });

  await test.step("the account cannot sign in and is gone from the list", async () => {
    const visitor = await newApi();
    const response = await visitor.post("/api/auth/sign-in/email", { data: { email: sam.email, password: sam.password } });
    await visitor.dispose();
    expect(response.ok()).toBe(false);
    await expect(page.getByText("No users found")).toBeVisible();
  });

  await test.step("the private recipe is deleted and the public one stays with a deleted user", async () => {
    expect((await api.get(`/api/v1/recipes/${privateId}`)).status()).toBe(404);
    const kept = await api.get(`/api/v1/recipes/${publicId}`);
    expect(kept.status()).toBe(200);
    expect((await kept.json()).owner.displayName).toBe("Deleted user");
  });
  await api.dispose();
});
