import { expect, test } from "@playwright/test";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

const lotte = { name: "Lotte", email: "lotte@example.com", password: "barley-soup-2027" };
const otto = { name: "Otto", email: "otto@example.com", password: "barley-bread-2027" };

test("recipes as a list from the start, on My recipes and Discover, back returns to the same place, and cards stay chosen", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");
  test.setTimeout(90_000);
  const api = await adminApi();
  await createUser(api, lotte);
  await createUser(api, otto);
  await api.dispose();
  const own = await signedInApi(lotte.email, lotte.password);
  for (let index = 1; index <= 45; index += 1) await createRecipe(own, { title: `Listed ${String(index).padStart(2, "0")}` });
  await own.dispose();
  const other = await signedInApi(otto.email, otto.password);
  await createRecipe(other, { title: "List view stew", visibility: "public" });
  await other.dispose();

  await signInThroughUi(page, lotte.email, lotte.password);

  await test.step("the list comes in chunks and a recipe deep in it leads back to the same place", async () => {
    await expect(page.getByRole("button", { name: "Show as cards" })).toBeVisible();
    const first = page.getByRole("link", { name: /Listed 01/ });
    await expect(first).toHaveCount(0);
    await expect.poll(async () => {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      return first.count();
    }).toBe(1);
    const deep = page.getByRole("link", { name: /Listed 05/ });
    await deep.evaluate((element) => element.scrollIntoView({ block: "center" }));
    const left = await page.evaluate(() => window.scrollY);
    await deep.click();
    await expect(page.getByRole("heading", { level: 1, name: "Listed 05" })).toBeVisible();
    await page.goBack();
    await expect(deep).toBeInViewport();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(left - 5);
  });

  await test.step("Discover shows a list too, with the bookmark at the end of the row, sorted by rating", async () => {
    await page.goto("/discover");
    await expect(page.getByText(/recipes? · best rated first/)).toBeVisible();
    await expect(page.getByRole("link", { name: /List view stew.*by Otto/ })).toBeVisible();
    await page.getByRole("button", { name: "Save List view stew to" }).click();
    await expect(page.getByRole("dialog", { name: "Save to" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Save to" })).toBeHidden();
    await page.getByRole("button", { name: "Show as cards" }).click();
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Show as list" })).toBeVisible();
  });
});
