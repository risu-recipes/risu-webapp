import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { signInThroughUi } from "./support/ui";

const KEYBOARD_HEIGHT = 340;

// Builds on the instance and the administrator the flow spec sets up
test("a sheet stays inside the visible area when the phone keyboard opens", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");

  const api = await adminApi();
  // Enough recipes that the picker is taller than the screen without the keyboard
  const ids: string[] = [];
  for (let n = 1; n <= 12; n++) ids.push(await createRecipe(api, { title: `Keyboard sheet ${n}` }));

  try {
    // A phone keyboard shrinks the visual viewport and leaves the layout viewport as it is. A headless browser has no
    // keyboard, so the test swaps in a visual viewport it can shrink the same way.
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

    // The sheet follows the shorter viewport (its bottom edge moves up) ...
    await expect.poll(async () => (await insideScreen()).sheetBottom).toBeLessThanOrEqual((await insideScreen()).visible);
    // ... and must not grow past the top of the screen to do so
    const after = await insideScreen();
    expect(after.sheetTop).toBeGreaterThanOrEqual(0);
    expect(after.fieldTop).toBeGreaterThanOrEqual(0);
    expect(after.fieldBottom).toBeLessThanOrEqual(after.visible);
    // What does not fit scrolls inside the sheet
    await dialog.getByRole("button", { name: /Keyboard sheet 12/ }).scrollIntoViewIfNeeded();
    await expect(dialog.getByRole("button", { name: /Keyboard sheet 12/ })).toBeInViewport();
  } finally {
    for (const id of ids) await api.delete(`/api/v1/recipes/${id}`);
    await api.dispose();
  }
});
