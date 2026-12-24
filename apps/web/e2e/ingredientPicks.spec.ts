import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { signInThroughUi } from "./support/ui";

/** Taps an option once the list takes taps, where it is; `locator.tap()` scrolls to try again, which closes the list */
async function tapOption(page: Page, name: string | RegExp) {
  const option = page.getByRole("option", { name, exact: true }).first();
  await expect(option).toBeVisible();
  const middle = () => option.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const point = { x: x + width / 2, y: y + height / 2 };
    return element.contains(document.elementFromPoint(point.x, point.y)) ? point : null;
  });
  await expect.poll(middle).not.toBeNull();
  const point = (await middle())!;
  await page.touchscreen.tap(point.x, point.y);
}

test("typing ingredients on a phone: a tapped food leads to its amount, a tapped unit to the next line", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Taps need the touch profile");
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/add-recipe");
  const line = page.getByRole("group", { name: "New ingredient" });
  // Not by role: the open list of a field hides the rest of the page from screen readers
  const name = page.locator(".ingredient-line__name input");
  const amount = page.locator(".ingredient-line__amount input");
  const unit = page.locator(".ingredient-line__unit input");
  const selection = () => amount.evaluate((input: HTMLInputElement) => input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0));
  // The keyboard of a phone closes as soon as no field has the focus
  await page.evaluate(() => {
    document.addEventListener("focusout", (event) => {
      if (!event.relatedTarget) document.body.dataset.lostFocus = "true";
    });
  });

  await test.step("a food, its amount and a unit, picked by tap", async () => {
    await expect(line).toBeVisible();
    await line.evaluate((element) => element.scrollIntoView({ block: "center" }));
    await name.tap();
    await page.keyboard.type("red oni");
    await tapOption(page, /Red onion/);
    await expect(name).toHaveValue("Red onion");
    await expect(amount).toBeFocused();
    expect(await selection()).toBe("1");
    await expect(page.getByRole("option")).toHaveCount(0);
    await page.keyboard.type("250");
    await page.keyboard.press("Enter");
    await expect(unit).toBeFocused();
    await tapOption(page, "g");
    await expect(name).toBeFocused();
    await expect(name).toHaveValue("");
    await expect(amount).toHaveValue("1");
    await expect(unit).toHaveValue("");
    await expect(page.getByRole("option")).toHaveCount(0);
    await expect(page.locator("[data-ingredient]")).toHaveText([/250 g\s*Red onion/]);
  });

  await test.step("the same with the arrow keys and Enter", async () => {
    await page.keyboard.type("garl");
    await expect(page.getByRole("option").first()).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(amount).toBeFocused();
    await page.keyboard.type("2");
    await page.keyboard.press("Enter");
    await page.keyboard.type("clov");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(name).toBeFocused();
    await expect(page.locator("[data-ingredient]")).toHaveCount(2);
  });

  await test.step("a unit picked before there is a name leads to the name", async () => {
    await unit.tap();
    await tapOption(page, "ml");
    await expect(name).toBeFocused();
    await expect(unit).toHaveValue("ml");
    await expect(page.locator("[data-ingredient]")).toHaveCount(2);
  });

  expect(await page.evaluate(() => document.body.dataset.lostFocus)).toBeUndefined();

  await test.step("in the ingredient's sheet a tapped food leads to the amount and nothing closes", async () => {
    await page.locator("[data-ingredient]").first().tap();
    const sheet = page.getByRole("dialog", { name: "Edit ingredient" });
    await sheet.getByLabel("Name").fill("");
    await sheet.getByLabel("Name").pressSequentially("carro");
    await tapOption(page, /Carrot/);
    await expect(sheet.getByLabel("Amount")).toBeFocused();
    await page.keyboard.type("3");
    await expect(sheet.getByLabel("Amount")).toHaveValue("3");
    await sheet.getByRole("button", { name: "Save" }).tap();
    await expect(page.locator("[data-ingredient]").first()).toHaveText(/3 g\s*Carrot/);
  });
});
