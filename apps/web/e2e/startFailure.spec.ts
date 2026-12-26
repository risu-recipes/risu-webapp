import type { Browser, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

// Without its code there is no app to tell that something is wrong, so index.html does it (see its second script)
test.describe("the app does not start", () => {
  const open = async (browser: Browser, locale: string): Promise<Page> => (await browser.newContext({ locale })).newPage();

  test("says so when its code cannot be loaded, and starts after a reload", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "The same page in both layouts");
    const page = await open(browser, "en-US");
    await page.route("**/assets/*.js", (route) => route.abort());
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Risu could not start" })).toBeVisible();
    await page.unroute("**/assets/*.js");
    await page.getByRole("button", { name: "Reload" }).click();
    await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
    await page.context().close();
  });

  test("says in German that it is still loading while its code is on its way", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "The same page in both layouts");
    const page = await open(browser, "de-AT");
    await page.clock.install();
    // Never answered
    await page.route("**/assets/*.js", () => {});
    await page.goto("/login", { waitUntil: "commit" });
    await expect(page.getByRole("status", { name: "Loading" })).toBeVisible();
    await page.clock.fastForward(60_000);
    await expect(page.getByText("Lädt noch. Deine Verbindung scheint langsam zu sein.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Risu konnte nicht starten" })).toBeHidden();
    await page.context().close();
  });

  test("says so when its code has arrived but does nothing, as in a browser that is too old", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "The same page in both layouts");
    const page = await open(browser, "en-US");
    await page.clock.install();
    await page.route("**/assets/*.js", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
    await page.goto("/login", { waitUntil: "load" });
    await page.clock.fastForward(20_000);
    await expect(page.getByRole("heading", { name: "Risu could not start" })).toBeVisible();
    await expect(page.getByText("Still loading.")).toBeHidden();
    await page.context().close();
  });
});
