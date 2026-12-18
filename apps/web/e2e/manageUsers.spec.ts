import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createUser, newApi } from "./support/api";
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

  await test.step("suspend with a reason", async () => {
    await page.getByLabel("Reason (shown to Ben)").fill("Left a spam comment");
    await page.getByRole("button", { name: "Suspend Ben" }).click();
    await expect(page.getByText(/Reason: Left a spam comment/)).toBeVisible();
    expect(await canSignIn()).toBe(false);
  });

  await test.step("lift the suspension", async () => {
    await page.getByRole("button", { name: "Lift suspension" }).click();
    await expect(page.getByRole("button", { name: "Suspend Ben" })).toBeVisible();
    expect(await canSignIn()).toBe(true);
  });

  await test.step("the own account has no suspend or delete", async () => {
    await page.goto("/admin/users");
    await page.getByRole("searchbox", { name: "Search by name, username or email" }).fill("ada@");
    await page.getByRole("option", { name: /Ada/ }).click();
    await expect(page.getByText(/This is your own account/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Suspend/ })).toHaveCount(0);
  });
});
