import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { signInThroughUi } from "./support/ui";

// The server sends a strict Content-Security-Policy; a page that needs something it forbids would break in
// production only, so this walks the main screens and fails on any violation the browser reports.
test("the main screens run without Content-Security-Policy violations", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");
  const api = await adminApi();
  const id = await createRecipe(api, { title: "Policy soup", ingredients: [{ name: "Tomatoes", amount: 2, unit: "pcs" }] });
  await api.dispose();

  const violations: string[] = [];
  await page.exposeFunction("reportViolation", (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      void (window as unknown as { reportViolation: (text: string) => void }).reportViolation(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) violations.push(message.text());
  });

  await page.goto("/login");
  await signInThroughUi(page, admin.email, admin.password);
  await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
  for (const path of [`/recipe/${id}`, `/recipe/${id}/cook`, "/discover", "/shopping-list", "/settings/mcp", "/admin/settings"]) {
    await page.goto(path);
    await expect(page.locator("#root")).not.toBeEmpty();
    await page.waitForTimeout(500);
  }
  expect(violations).toEqual([]);

  const response = await page.request.get("/");
  expect(response.headers()["content-security-policy"]).toContain("script-src 'self' 'sha256-");
});
