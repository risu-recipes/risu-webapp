import { expect, test } from "@playwright/test";
import { adminApi, createResetLink, createUser } from "./support/api";

const user = { name: "Noa", email: "noa@example.com", password: "old-password-2027" };
const newPassword = "lentil-salad-2027";

test("an admin's reset link sets a new password that works at the login", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const api = await adminApi();
  const userId = await createUser(api, user);
  const link = await createResetLink(api, userId);
  await api.dispose();

  await page.goto(link);
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Repeat new password").fill(newPassword);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();

  await test.step("the link works once", async () => {
    await page.context().clearCookies();
    await page.goto(link);
    await page.getByLabel("New password", { exact: true }).fill(newPassword);
    await page.getByLabel("Repeat new password").fill(newPassword);
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByRole("heading", { name: "This link has expired or was already used" })).toBeVisible();
  });
});
