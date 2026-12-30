import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";

export async function signInThroughUi(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await fillInLogin(page, email, password);
}

async function fillInLogin(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
}

/** Through the sheet behind the + */
export async function chooseHowToAdd(page: Page, way: "Manually" | "Import from link" | "Import with AI"): Promise<void> {
  // An empty recipe list has the same button once more
  await page.getByRole("button", { name: "Add recipe" }).first().click();
  await page.getByRole("dialog", { name: "Add recipe" }).getByRole("option", { name: way }).click();
}

async function setNewPassword(page: Page, link: string, password: string): Promise<void> {
  await page.goto(link);
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Repeat new password").fill(password);
  await page.getByRole("button", { name: "Save password" }).click();
}

export async function expectResetLinkWorksOnce(page: Page, link: string, email: string, password: string): Promise<void> {
  await setNewPassword(page, link, password);
  await expect(page).toHaveURL(/\/login$/);
  await fillInLogin(page, email, password);
  await page.context().clearCookies();
  await setNewPassword(page, link, password);
  await expect(page.getByRole("heading", { name: "This link has expired or was already used" })).toBeVisible();
}

export async function expectFilterButtonInsideSearch(page: Page): Promise<void> {
  const button = await boxOf(page.getByRole("button", { name: "Filter and sort" }));
  const field = await boxOf(page.locator(".search-field__group").filter({ has: page.getByRole("button", { name: "Filter and sort" }) }));
  expect(button.width).toBeGreaterThanOrEqual(32);
  expect(button.x).toBeGreaterThanOrEqual(field.x);
  expect(button.x + button.width).toBeLessThanOrEqual(field.x + field.width);
}

async function boxOf(locator: Locator) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

export async function expectApart(first: Locator, second: Locator): Promise<void> {
  const [left, right] = [await boxOf(first), await boxOf(second)];
  expect(Math.round(right.x - left.x - left.width)).toBeGreaterThanOrEqual(12);
}

/** `from` counts from the element's top left corner. The drag is slow enough not to be a flick */
export async function touchDrag(page: Page, target: Locator, by: { x?: number; y?: number }, from?: { x: number; y: number }, restMs = 0): Promise<void> {
  const box = await boxOf(target);
  const start = from ? { x: box.x + from.x, y: box.y + from.y } : { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const touch = await page.context().newCDPSession(page);
  const steps = 8;
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
  for (let step = 1; step <= steps; step++) {
    const point = { x: start.x + ((by.x ?? 0) * step) / steps, y: start.y + ((by.y ?? 0) * step) / steps };
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point] });
    await page.waitForTimeout(20);
  }
  if (restMs > 0) await page.waitForTimeout(restMs);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await touch.detach();
}

export async function longPress(page: Page, target: Locator): Promise<void> {
  const box = await boxOf(target);
  const touch = await page.context().newCDPSession(page);
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
  await page.waitForTimeout(800);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await touch.detach();
}

/** The finger rests before lifting, so it is not a flick */
export async function touchScroll(page: Page, target: Locator, y: number): Promise<void> {
  await touchDrag(page, target, { y }, undefined, 700);
}

export async function swipeSheetDown(page: Page, sheet: Locator): Promise<void> {
  const handle = sheet.locator("[data-slot=drawer-handle]");
  await handle.click({ trial: true });
  await touchDrag(page, handle, { y: (await boxOf(sheet)).height * 0.6 });
}

export async function dragHandleTo(page: Page, handle: Locator, target: Locator): Promise<void> {
  await handle.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const from = await boxOf(handle);
  const to = await boxOf(target);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 8, { steps: 4 });
  await page.mouse.move(from.x + from.width / 2, to.y + to.height / 2, { steps: 20 });
  await page.mouse.up();
}
