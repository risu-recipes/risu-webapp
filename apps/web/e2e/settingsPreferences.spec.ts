import { expect, test } from "@playwright/test";
import { adminApi, createUser } from "./support/api";
import { signInThroughUi } from "./support/ui";

const user = { name: "Theo", email: "theo@example.com", password: "tomato-soup-2027" };

test("a user changes the theme and it stays after a reload, also on a device without local settings", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const api = await adminApi();
  await createUser(api, user);
  await api.dispose();

  await signInThroughUi(page, user.email, user.password);
  await page.goto("/settings");
  await page.getByRole("option", { name: /^Theme/ }).click();
  await page.getByRole("listbox", { name: "Theme" }).getByRole("option", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await test.step("saved with the account", async () => {
    await expect.poll(async () => (await (await page.request.get("/api/v1/me")).json()).user.theme).toBe("dark");
  });

  await test.step("still dark after a reload", async () => {
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.getByRole("option", { name: /^Theme/ })).toContainText("Dark");
  });

  await test.step("dark on a device that has forgotten its local setting", async () => {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  await test.step("units are saved too", async () => {
    await page.getByRole("option", { name: /^Units/ }).click();
    await page.getByRole("listbox", { name: "Units" }).getByRole("option", { name: "Metric" }).click();
    await expect(page.getByRole("option", { name: /^Units/ })).toContainText("Metric");
    await expect.poll(async () => (await (await page.request.get("/api/v1/me")).json()).user.units).toBe("metric");
  });
});
