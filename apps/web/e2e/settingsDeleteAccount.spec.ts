import { expect, test } from "@playwright/test";
import { adminApi, createUser, newApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const user = { name: "Dora", email: "dora@example.com", password: "tomato-soup-2027" };

test("a user deletes their account after typing the username and the password, and cannot sign in again", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const api = await adminApi();
  await createUser(api, user);
  await api.dispose();

  await signInThroughUi(page, user.email, user.password);
  await page.goto("/settings/account");
  await page.getByRole("option", { name: "Delete account" }).click();
  await expect(page.getByRole("dialog").getByText(/Your private recipes will be deleted/)).toBeVisible();
  await page.getByLabel("Current password").fill(user.password);

  await test.step("Delete forever waits for the username", async () => {
    const confirm = page.getByLabel("Type your username (dora) to confirm");
    const deleteForever = page.getByRole("button", { name: "Delete forever" });
    await expect(deleteForever).toBeDisabled();
    await confirm.fill("dor");
    await expect(deleteForever).toBeDisabled();
    await confirm.fill(" Dora ");
    await expect(deleteForever).toBeEnabled();
    await deleteForever.click();
  });

  await test.step("the session ends with the account", async () => {
    await expect.poll(async () => (await page.request.get("/api/v1/me")).status()).toBe(401);
  });

  await test.step("the credentials no longer work", async () => {
    const visitor = await newApi();
    const response = await visitor.post("/api/auth/sign-in/email", { data: { email: user.email, password: user.password } });
    await visitor.dispose();
    expect(response.ok()).toBe(false);
  });
});
