import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { signInThroughUi } from "./support/ui";

const KEYBOARD_HEIGHT = 340;

test("a sheet stays inside the visible area when the phone keyboard opens", async ({ page }) => {
  const api = await adminApi();
  // Enough to make the picker taller than the screen
  const ids: string[] = [];
  for (let n = 1; n <= 12; n++) ids.push(await createRecipe(api, { title: `Keyboard sheet ${n}` }));

  try {
    // Headless has no keyboard, so swap in a visual viewport the test can shrink
    await page.addInitScript(() => {
      const fake = new EventTarget();
      let keyboard = 0;
      Object.defineProperties(fake, {
        height: { get: () => window.innerHeight - keyboard },
        width: { get: () => window.innerWidth },
        offsetTop: { value: 0 },
        offsetLeft: { value: 0 },
        pageTop: { value: 0 },
        pageLeft: { value: 0 },
        scale: { value: 1 },
      });
      Object.defineProperty(window, "visualViewport", { value: fake, configurable: true });
      (window as unknown as { openKeyboard: (height: number) => void }).openKeyboard = (height) => {
        keyboard = height;
        fake.dispatchEvent(new Event("resize"));
      };
    });

    await signInThroughUi(page, admin.email, admin.password);
    await page.goto("/meal-plan");
    await page.getByRole("button", { name: /Add recipe for/ }).first().click();
    const dialog = page.getByRole("dialog");
    const search = dialog.getByRole("searchbox", { name: "Search recipes" });
    await expect(search).toBeVisible();
    const insideScreen = async () => {
      const visible = await page.evaluate(() => window.visualViewport!.height);
      const [sheet, field] = await Promise.all([dialog.boundingBox(), search.boundingBox()]);
      return { visible, sheetTop: sheet?.y ?? -1, sheetBottom: (sheet?.y ?? 0) + (sheet?.height ?? 0), fieldTop: field?.y ?? -1, fieldBottom: (field?.y ?? 0) + (field?.height ?? 0) };
    };
    expect((await insideScreen()).sheetTop).toBeGreaterThanOrEqual(0);

    await search.focus();
    await page.evaluate((height) => (window as unknown as { openKeyboard: (height: number) => void }).openKeyboard(height), KEYBOARD_HEIGHT);

    await expect.poll(async () => (await insideScreen()).sheetBottom).toBeLessThanOrEqual((await insideScreen()).visible);
    const after = await insideScreen();
    expect(after.sheetTop).toBeGreaterThanOrEqual(0);
    expect(after.fieldTop).toBeGreaterThanOrEqual(0);
    expect(after.fieldBottom).toBeLessThanOrEqual(after.visible);
    await dialog.getByRole("button", { name: /Keyboard sheet 12/ }).scrollIntoViewIfNeeded();
    await expect(dialog.getByRole("button", { name: /Keyboard sheet 12/ })).toBeInViewport();
  } finally {
    for (const id of ids) await api.delete(`/api/v1/recipes/${id}`);
    await api.dispose();
  }
});
