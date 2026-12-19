import { expect, test } from "@playwright/test";
import { adminApi, createInviteLink } from "./support/api";

test("an invited person registers through the link and lands signed in", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const api = await adminApi();
  const link = await createInviteLink(api, "leo@example.com");
  await api.dispose();

  await page.goto(link);
  await expect(page.getByRole("heading", { name: /You are invited to/ })).toBeVisible();
  // The invite is for one address
  await expect(page.getByLabel("Email")).toHaveValue("leo@example.com");
  await expect(page.getByLabel("Email")).not.toBeEditable();

  await page.getByLabel("Name", { exact: true }).fill("Leo");
  // Suggested from the name
  await expect(page.getByLabel("Username")).toHaveValue("leo");
  // No divider line between the "@" and the name
  await expect(page.locator("[data-slot=input-group-prefix]")).toHaveCSS("border-right-width", "0px");
  await page.getByLabel("Password", { exact: true }).fill("plum-cake-2027");
  await page.getByLabel("Repeat password").fill("plum-cake-2027");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByText("@leo")).toBeVisible();

  await test.step("the link works once", async () => {
    await page.context().clearCookies();
    await page.goto(link);
    await expect(page.getByRole("heading", { name: "This link has expired or was already used" })).toBeVisible();
  });
});
