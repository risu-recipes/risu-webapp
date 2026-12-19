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

test("a form that showed a field error sends the next try without a pause (login and reset)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const api = await adminApi();
  const userId = await createUser(api, { name: "Pim", email: "pim@example.com", password: "old-password-2027" });
  const link = await createResetLink(api, userId);
  await api.dispose();

  await test.step("the login sends once the empty fields are filled", async () => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText("Email is required")).toBeVisible();
    await page.getByLabel("Email").fill("pim@example.com");
    await page.getByLabel("Password", { exact: true }).fill("old-password-2027");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
    await page.context().clearCookies();
  });

  await test.step("the reset form sends once a too short password is replaced", async () => {
    await page.goto(link);
    await page.getByLabel("New password", { exact: true }).fill("short");
    await page.getByLabel("Repeat new password").fill("short");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByText("Password must be at least 8 characters")).toBeVisible();
    await page.getByLabel("New password", { exact: true }).fill(newPassword);
    await page.getByLabel("Repeat new password").fill(newPassword);
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
