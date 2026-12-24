import { expect, test } from "@playwright/test";
import { adminApi, createUser } from "./support/api";
import { solidPng } from "./support/png";
import { signInThroughUi } from "./support/ui";

const vera = { name: "Vera", email: "vera@example.com", password: "tomato-soup-2027" };
const taken = { name: "Tamsin", email: "tamsin@example.com", password: "tomato-soup-2027" };

test("a user changes name, username and bio, the photo and the language, and each is kept", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");
  test.setTimeout(120_000);

  const api = await adminApi();
  await createUser(api, vera);
  await createUser(api, taken);
  await api.dispose();
  const me = async () => (await (await page.request.get("/api/v1/me")).json()).user as { displayName: string; username: string; bio: string; image: string | null; locale: string | null };

  await signInThroughUi(page, vera.email, vera.password);
  await page.goto("/settings/profile");
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();

  await test.step("a username somebody else has is refused", async () => {
    await page.getByRole("textbox", { name: "Username" }).fill("tamsin");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("This username is taken")).toBeVisible();
    await expect(page).toHaveURL(/\/settings\/profile$/);
    expect((await me()).username).toBe("vera");
  });

  await test.step("display name, username and bio are saved", async () => {
    await page.getByLabel("Display name").fill("Vera Verde");
    await page.getByRole("textbox", { name: "Username" }).fill("vera_verde");
    await page.getByLabel("Bio").fill("I cook soup on Sundays.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByText("Vera Verde")).toBeVisible();
    expect(await me()).toMatchObject({ displayName: "Vera Verde", username: "vera_verde", bio: "I cook soup on Sundays." });
  });

  await test.step("the public profile is at the new username, and the old address stops working", async () => {
    await page.goto("/u/vera_verde");
    await expect(page.getByRole("heading", { name: "Vera Verde", exact: true })).toBeVisible();
    await expect(page.getByText("I cook soup on Sundays.")).toBeVisible();
    await page.goto("/u/vera");
    await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
  });

  await test.step("a photo is uploaded, stays after a reload and is removed again", async () => {
    await page.goto("/settings/profile");
    await expect(page.getByRole("button", { name: "Remove photo" })).toHaveCount(0);
    await page.locator("input[type=file]").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: solidPng() });
    await expect(page.getByText("Photo updated")).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible();
    expect((await me()).image).toContain("/avatars/");
    await page.reload();
    await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible();
    await page.getByRole("button", { name: "Remove photo" }).click();
    await expect(page.getByText("Photo removed")).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove photo" })).toHaveCount(0);
    expect((await me()).image).toBeNull();
  });

  await test.step("the language switches the app, is saved with the account and stays after a reload", async () => {
    await page.goto("/settings");
    await page.getByRole("option", { name: /^Language/ }).click();
    await page.getByRole("option", { name: "Deutsch" }).click();
    await expect(page.getByRole("heading", { name: "Einstellungen" })).toBeVisible();
    await expect.poll(async () => (await me()).locale).toBe("de");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Einstellungen" })).toBeVisible();
    // Another device without a local choice gets the saved language
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByRole("heading", { name: "Einstellungen" })).toBeVisible();
  });

  await test.step("and back to English", async () => {
    await page.getByRole("option", { name: /^Sprache/ }).click();
    await page.getByRole("option", { name: "English" }).click();
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    await expect.poll(async () => (await me()).locale).toBe("en");
  });
});
