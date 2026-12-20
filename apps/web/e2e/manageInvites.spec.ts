import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { signInThroughUi } from "./support/ui";

test("an admin invites a person through the screen and the copied link registers them", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin/invites");

  const link = await test.step("create an invite for an address and copy its link", async () => {
    await page.getByLabel("Email (optional)").fill("nora.invited@example.com");
    await page.getByRole("button", { name: "Create invite link" }).click();
    const created = page.getByRole("region", { name: "Your invite link" });
    const shown = (await created.locator("output").textContent()) ?? "";
    expect(shown).toContain("/register?invite=");
    await created.getByRole("button", { name: "Copy" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shown);
    return shown;
  });

  await test.step("the invite is listed as open", async () => {
    await expect(page.getByText("nora.invited@example.com")).toBeVisible();
  });

  await test.step("the person opens the link and creates an account", async () => {
    const visitor = await browser.newContext();
    const visitorPage = await visitor.newPage();
    await visitorPage.goto(link);
    await expect(visitorPage.getByLabel("Email")).toHaveValue("nora.invited@example.com");
    await visitorPage.getByLabel("Name", { exact: true }).fill("Nora");
    await visitorPage.getByLabel("Password", { exact: true }).fill("plum-cake-2027");
    await visitorPage.getByLabel("Repeat password").fill("plum-cake-2027");
    await visitorPage.getByRole("button", { name: "Create account" }).click();
    await expect(visitorPage.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
    await visitor.close();
  });

  await test.step("a used invite moves to the used list; an open one can be revoked", async () => {
    await page.reload();
    await expect(page.getByText("nora.invited@example.com")).toHaveCount(0);
    await page.getByRole("radio", { name: "Used" }).click();
    await expect(page.getByText("nora.invited@example.com")).toBeVisible();

    await page.getByRole("radio", { name: "Open" }).click();
    await page.getByRole("button", { name: "Create invite link" }).click();
    await page.getByRole("region", { name: "Your invite link" }).getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Revoke" }).click();
    await page.getByRole("alertdialog", { name: "Revoke this invite?" }).getByRole("button", { name: "Revoke" }).click();
    await expect(page.getByText("No invites here")).toBeVisible();
  });
});

test("the invite status filter is one row on a phone, and on desktop the header sits in the content column", async ({ page }, testInfo) => {
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin/invites");

  const chips = page.getByRole("radiogroup", { name: "Show invites" }).getByRole("radio");
  await expect(chips).toHaveCount(5);
  const tops = await chips.evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);

  if (testInfo.project.name !== "mobile") {
    const title = await page.getByRole("heading", { level: 1, name: "Invites" }).boundingBox();
    const body = await page.getByText("Create invite", { exact: true }).boundingBox();
    expect(title && body && Math.abs(title.x - body.x) < 80).toBe(true);
  }
});
