import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi } from "./support/api";
import { signInThroughUi, touchDrag } from "./support/ui";

test("a message is swiped away with a finger, and its button still works", async ({ page }) => {
  const api = await adminApi();
  await api.post("/api/v1/shopping-list/clear");
  await api.dispose();
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/shopping-list");
  const field = page.getByRole("textbox", { name: "Add an item" });
  const item = page.getByRole("checkbox", { name: /swiped tea/ });
  const toast = page.getByRole("alertdialog", { name: /Removed/ });
  const undo = toast.getByRole("button", { name: "Undo" });

  const remove = async () => {
    await page.getByRole("button", { name: "Options for swiped tea" }).click();
    await page.getByRole("option", { name: "Remove from list" }).click();
    await expect(item).toHaveCount(0);
    // Waits until the message has slid in
    await expect.poll(async () => (await toast.boundingBox())?.y).toBe(16);
  };

  await field.fill("swiped tea");
  await field.press("Enter");
  await expect(item).toBeVisible();
  await remove();

  await test.step("a short pull lets it go back to its place", async () => {
    await touchDrag(page, toast, { x: 40 });
    await expect.poll(async () => (await toast.boundingBox())?.x).toBe(16);
  });

  await test.step("a tap on Undo brings the item back", async () => {
    await undo.tap();
    await expect(item).toBeVisible();
    await expect(toast).toHaveCount(0);
  });

  await test.step("a swipe closes it without undoing, also one that starts on Undo", async () => {
    await remove();
    await touchDrag(page, undo, { x: -160 });
    // Well before it would go by itself
    await expect(toast).toHaveCount(0, { timeout: 2000 });
    await page.reload();
    await expect(field).toBeVisible();
    await expect(item).toHaveCount(0);
  });
});
