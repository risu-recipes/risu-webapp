import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { signInThroughUi } from "./support/ui";

/** Both places that name the build say `version`; the live channel answers with a `hello` and ends, so the app connects again and again */
async function serveVersion(page: Page, version: () => string) {
  await page.route("**/api/v1/instance", async (route) => {
    const response = await route.fetch();
    return route.fulfill({ response, json: { ...(await response.json()), build: version() } });
  });
  await page.route("**/api/v1/live", (route) => {
    const hello = { id: "0", topic: "instance", type: "hello", payload: { topics: ["instance"], version: version(), restoredAt: null } };
    return route.fulfill({ contentType: "text/event-stream", body: `retry: 200\nevent: hello\ndata: ${JSON.stringify(hello)}\n\n` });
  });
}

// Builds on the administrator the flow spec sets up
test("an open app loads the new version with the next change of page, once", async ({ page }) => {
  let version = "1";
  await serveVersion(page, () => version);
  let loads = 0;
  page.on("load", () => {
    loads += 1;
  });
  const connects = () => page.waitForResponse("**/api/v1/live");
  const tab = (name: string) => page.getByRole("navigation").getByRole("link", { name });

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/");
  await connects();
  loads = 0;
  await tab("Plan").click();
  await expect(page).toHaveURL(/\/meal-plan$/);
  await connects();
  expect(loads).toBe(0);

  version = "2";
  await connects();
  await connects();
  expect(loads).toBe(0);
  await tab("Shopping").click();
  await expect.poll(() => loads).toBe(1);
  await expect(page).toHaveURL(/\/shopping-list$/);

  // The loaded page counts from the new version, so there is no second time
  await connects();
  await connects();
  await tab("Plan").click();
  await expect(page).toHaveURL(/\/meal-plan$/);
  await connects();
  expect(loads).toBe(1);
});
