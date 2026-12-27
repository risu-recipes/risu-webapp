import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe } from "./support/api";
import { dragHandleTo, signInThroughUi } from "./support/ui";

/** Today on this machine as `YYYY-MM-DD` (the plan starts with it) */
const localToday = () => new Date().toLocaleDateString("sv");

const addDays = (date: string, days: number) => {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};

/** The card of a day by its name, like "Sat 26" */
const dayCard = (page: Page, date: string): Locator => {
  const day = new Date(`${date}T00:00:00Z`);
  const name = `${day.toLocaleDateString("en", { weekday: "short", timeZone: "UTC" })} ${day.getUTCDate()}`;
  return page.getByRole("group", { name: new RegExp(`^${name}(, today)?$`) });
};

// Builds on the instance and the administrator the flow spec sets up. The recipe titles avoid "e2e", which the recipe list spec counts.
test("plan meals, move one, fill the coming days from a rule, shop for them and subscribe to the calendar", async ({ page }) => {
  test.setTimeout(180_000);

  const api = await adminApi();
  await api.post("/api/v1/shopping-list/clear");
  const soupId = await createRecipe(api, { title: "Mealplan Soup", servings: 4, ingredients: [{ name: "Carrots", amount: 400, unit: "g" }] });
  const stewId = await createRecipe(api, { title: "Mealplan Stew", servings: 2, ingredients: [{ name: "Beef", amount: 300, unit: "g" }] });
  const today = localToday();
  const tomorrow = addDays(today, 1);
  const inThreeDays = addDays(today, 3);
  // Starts the plan fresh: the default rules go, so only the rule made below fills it
  const { rules } = (await (await api.get("/api/v1/meal-plan/rules")).json()) as { rules: { id: string }[] };
  for (const rule of rules) await api.delete(`/api/v1/meal-plan/rules/${rule.id}`);
  // And what an earlier try of this test planned
  const { entries } = (await (await api.get(`/api/v1/meal-plan?from=${addDays(today, -31)}&to=${addDays(today, 14)}`)).json()) as { entries: { id: string }[] };
  for (const entry of entries) await api.delete(`/api/v1/meal-plan/entries/${entry.id}`);

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/meal-plan");
  await expect(page.getByRole("heading", { name: "Meal plan" })).toBeVisible();
  await expect(page.locator(".plan-day[data-today=true]")).toBeVisible();

  await test.step("a text goes into an empty slot", async () => {
    await dayCard(page, today).getByRole("button", { name: /Add recipe for Dinner/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: "Own text" }).click();
    await dialog.getByRole("textbox", { name: "Meal" }).fill("Leftover pizza");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(dayCard(page, today).getByRole("button", { name: /Leftover pizza/ })).toBeVisible();
  });

  await test.step("a recipe is found by search and picked", async () => {
    await dayCard(page, tomorrow).getByRole("button", { name: /Add recipe for Lunch/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("searchbox", { name: "Search recipes" }).fill("Mealplan So");
    await expect(dialog.getByRole("button", { name: /Mealplan Stew/ })).toHaveCount(0);
    await dialog.getByRole("button", { name: /Mealplan Soup/ }).click();
    await expect(dayCard(page, tomorrow).getByRole("button", { name: /Mealplan Soup/ })).toBeVisible();
    await expect(dayCard(page, tomorrow).getByRole("link", { name: "Open Mealplan Soup" })).toHaveAttribute("href", `/recipe/${soupId}`);
  });

  await test.step("moving the recipe onto the text swaps the two", async () => {
    await dayCard(page, tomorrow).getByRole("button", { name: /Mealplan Soup/ }).click();
    await page.getByRole("option", { name: /Move to another day/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Day").fill(today);
    await dialog.getByRole("radio", { name: "Dinner" }).click();
    await expect(dialog.getByText("This swaps places with Leftover pizza.")).toBeVisible();
    await dialog.getByRole("button", { name: "Swap", exact: true }).click();
    await expect(dayCard(page, today).getByRole("button", { name: /Mealplan Soup/ })).toBeVisible();
    await expect(dayCard(page, tomorrow).getByRole("button", { name: /Leftover pizza/ })).toBeVisible();
  });

  await test.step("a rule fills the empty dinners of the coming days", async () => {
    const fillGroup = page.getByRole("group", { name: "Fill the plan" });
    // Without rules there is nothing to fill with, so the sheet leads to them
    await fillGroup.getByRole("button", { name: "Fill" }).click();
    await expect(page.getByRole("dialog").getByRole("link", { name: "New rule" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await fillGroup.getByRole("link", { name: "Rules" }).click();
    await expect(page).toHaveURL(/\/meal-plan\/rules$/);
    await page.getByRole("link", { name: "New rule" }).click();
    await page.getByRole("textbox", { name: "Name" }).fill("All dinners");
    const slots = page.getByRole("toolbar", { name: "Slots" });
    await slots.getByRole("button", { name: "Breakfast" }).click();
    await slots.getByRole("button", { name: "Dinner" }).click();
    await expect(page.getByText(/recipes? match/)).toBeVisible();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("link", { name: "Edit rule All dinners" })).toBeVisible();
    await page.goto("/meal-plan");
    await expect(fillGroup.getByRole("link", { name: "Rules" })).toBeVisible();
    await fillGroup.getByRole("button", { name: "Fill" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Fill empty slots" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // The plan fills seven days ahead; the dinner of one of them says in its sheet which rule picked it
    await dayCard(page, inThreeDays).getByRole("button").last().click();
    await expect(page.getByRole("dialog").getByText("by rule: All dinners")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  await test.step("a cleared dinner is empty until the plan is filled again", async () => {
    const empty = dayCard(page, inThreeDays).getByRole("button", { name: /Add recipe for Dinner/ });
    const clear = async () => {
      await dayCard(page, inThreeDays).getByRole("button").last().click();
      await page.getByRole("option", { name: "Clear slot" }).click();
      await expect(empty).toBeVisible();
    };
    await clear();
    await page.getByRole("group", { name: "Fill the plan" }).getByRole("button", { name: "Fill" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Fill empty slots" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(empty).toHaveCount(0);
    await clear();
  });

  await test.step("the coming days go on the shopping list with the added and the left out", async () => {
    await page.getByRole("button", { name: "Add to shopping list" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("From", { exact: true })).toHaveValue(today);
    await expect(dialog.getByLabel("To", { exact: true })).toHaveValue(addDays(today, 6));
    await expect(dialog.getByRole("list", { name: "Planned recipes" })).toBeVisible();
    await dialog.getByRole("button", { name: "Add to list" }).click();
    await expect(dialog.getByText(/Added \d+ recipes? to the shopping list/)).toBeVisible();
    await expect(dialog.getByText("Leftover pizza")).toBeVisible();
    await expect(dialog.getByText("not a recipe")).toBeVisible();
    await dialog.getByRole("link", { name: "Open shopping list" }).click();
    await expect(page).toHaveURL(/\/shopping-list$/);
    await expect(page.getByRole("link", { name: "Mealplan Soup", exact: true })).toBeVisible();
  });

  await test.step("a meal slot is dragged by its handle and the order is saved", async () => {
    await page.goto("/meal-plan/settings");
    const slotNames = page.getByRole("listitem").locator(".row-title");
    await expect(slotNames.first()).toBeVisible();
    const before = await slotNames.allTextContents();
    expect(before.length).toBeGreaterThan(1);
    const last = before[before.length - 1]!;
    await dragHandleTo(page, page.getByRole("button", { name: `Drag to reorder ${last}`, exact: true }), page.getByRole("listitem").first());
    await expect(slotNames).toHaveText([last, ...before.slice(0, -1)]);
    await page.reload();
    await expect(slotNames).toHaveText([last, ...before.slice(0, -1)]);
    await dragHandleTo(page, page.getByRole("button", { name: `Drag to reorder ${last}`, exact: true }), page.getByRole("listitem").last());
    await expect(slotNames).toHaveText(before);
    await page.reload();
    await expect(slotNames).toHaveText(before);
  });

  await test.step("the calendar feed is turned on and its link serves the plan", async () => {
    await page.goto("/meal-plan/settings");
    const toggle = page.getByRole("switch", { name: "Calendar feed" });
    await toggle.click({ force: true });
    await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
    const link = ((await (await page.request.get("/api/v1/meal-plan/calendar-feed")).json()) as { url: string }).url;
    const path = new URL(link).pathname;
    const feed = await page.request.get(path);
    expect(feed.ok()).toBe(true);
    expect(feed.headers()["content-type"]).toContain("text/calendar");
    const body = await feed.text();
    expect(body).toContain("BEGIN:VCALENDAR");
    expect(body).toContain("Mealplan Soup");

    // Off for good: calendars with this link stop, so it asks
    await toggle.click({ force: true });
    const question = page.getByRole("alertdialog", { name: "Turn off the calendar feed?" });
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toHaveCount(0);
    await expect(toggle).toBeChecked();
    expect((await page.request.get(path)).ok()).toBe(true);
    await toggle.click({ force: true });
    await question.getByRole("button", { name: "Turn off" }).click();
    await expect(page.getByRole("button", { name: "Copy link" })).toHaveCount(0);
    expect((await page.request.get(path)).status()).toBe(404);
  });

  await test.step("the list starts today, loads more days on scrolling down and leads back up", async () => {
    await page.goto("/meal-plan");
    await expect(dayCard(page, today)).toBeVisible();
    await expect(dayCard(page, addDays(today, -1))).toHaveCount(0);
    await expect(page.getByText(/^Next week · /)).toBeVisible();
    const days = page.locator(".plan-day");
    const before = await days.count();
    await days.last().scrollIntoViewIfNeeded();
    await expect.poll(() => days.count()).toBeGreaterThan(before);

    // Back from a recipe further down, the plan is where it was left
    const later = addDays(today, 6);
    await dayCard(page, later).scrollIntoViewIfNeeded();
    // The browser reports a scroll with its next frame; a click would come before that, which no finger does
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    // Its dinner came from the rule, which picks among the recipes of the other specs too
    await dayCard(page, later).getByRole("link", { name: /^Open / }).click();
    await expect(page).toHaveURL(/\/recipe\//);
    await page.goBack();
    await expect(dayCard(page, later)).toBeInViewport();

    await page.getByRole("button", { name: "Today", exact: true }).click();
    await expect(dayCard(page, today)).toBeInViewport();
    await expect(page.getByRole("button", { name: "Today", exact: true })).toHaveCount(0);
  });

  await test.step("the month looks back, at what was planned and without changing it", async () => {
    // Planned through the API: the app itself plans nothing in the past
    const monthBefore = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    monthBefore.setUTCDate(0);
    const past = monthBefore.toISOString().slice(0, 10);
    const { plan } = (await (await api.get(`/api/v1/meal-plan?from=${past}&to=${past}`)).json()) as { plan: { slots: { id: string; key: string }[] } };
    const dinner = plan.slots.find((slot) => slot.key === "dinner")!.id;
    expect((await api.post("/api/v1/meal-plan/entries", { data: { date: past, slotId: dinner, recipeId: stewId } })).ok()).toBe(true);

    await page.getByRole("button", { name: "Show month" }).click();
    const month = (date: Date) => date.toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });
    await expect(page.locator(".calendar__heading")).toHaveText(month(new Date(`${today}T00:00:00Z`)));
    await page.getByRole("button", { name: "Previous month" }).click();
    await expect(page.locator(".calendar__heading")).toHaveText(month(monthBefore));
    await page.getByRole("button", { name: new RegExp(`${monthBefore.getUTCDate()} ${month(monthBefore)}, 1 meal planned$`) }).click();
    const day = page.locator(".plan-day");
    await expect(day.getByRole("link", { name: /Mealplan Stew/ })).toHaveAttribute("href", `/recipe/${stewId}`);
    await expect(day.getByText("Nothing planned")).toHaveCount(plan.slots.length - 1);
    await expect(day.getByRole("button")).toHaveCount(0);
  });

  await test.step("the plan opens the way it was left, as the account keeps it", async () => {
    await expect.poll(async () => ((await (await page.request.get("/api/v1/me")).json()) as { user: { planView: string } }).user.planView).toBe("month");
    await page.reload();
    await expect(page.getByRole("button", { name: "Next month" })).toBeVisible();
    await page.getByRole("button", { name: "Show list" }).click();
    await expect(dayCard(page, today)).toBeVisible();
    await expect.poll(async () => ((await (await page.request.get("/api/v1/me")).json()) as { user: { planView: string } }).user.planView).toBe("week");
  });

  await test.step("the time zone comes from the browser at first sign-in and can be changed for a personal plan", async () => {
    const browserZone = await page.evaluate(() => new Intl.DateTimeFormat().resolvedOptions().timeZone);
    const me = async () => ((await (await page.request.get("/api/v1/me")).json()) as { user: { timezone: string | null } }).user;
    // The app saves it on its own right after signing in
    await expect.poll(async () => (await me()).timezone).toBe(browserZone);

    await page.goto("/meal-plan/settings");
    await page.getByRole("option", { name: /Time zone/ }).click();
    const dialog = page.getByRole("dialog");
    const field = dialog.getByRole("combobox", { name: "Time zone" });
    // The whole list opens with the zone set so far chosen; typing replaces its name and narrows the list
    await field.click();
    await expect(page.getByRole("option", { name: "New York (GMT-", exact: false })).toHaveCount(1);
    await page.keyboard.type("GMT+9");
    await expect(page.getByRole("option", { name: "Seoul (GMT+9)", exact: true })).toBeVisible();
    await expect(page.getByRole("option", { name: /^New York/ })).toHaveCount(0);
    await field.fill("tokyo");
    await page.keyboard.press("Enter");
    await expect(field).toHaveValue("Tokyo (GMT+9)");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("option", { name: /Time zone/ })).toContainText("Tokyo (GMT+9)");
    expect((await me()).timezone).toBe("Asia/Tokyo");
    // Back to the machine's own, so the other specs keep their "today"
    expect((await api.patch("/api/v1/me/preferences", { data: { timezone: browserZone } })).ok()).toBe(true);
  });

  for (const id of [soupId, stewId]) await api.delete(`/api/v1/recipes/${id}`);
  await api.dispose();
});

test("the buttons above the plan fit on small phones, in German too", async ({ page }) => {
  await signInThroughUi(page, admin.email, admin.password);
  for (const [language, label] of [["de", "Auf die Einkaufsliste"], ["en", "Add to shopping list"]] as const) {
    await page.evaluate((id) => localStorage.setItem("risu.language", id), language);
    for (const width of [320, 360]) {
      await page.setViewportSize({ width, height: 740 });
      await page.goto("/meal-plan");
      const button = page.getByRole("button", { name: label });
      await expect(button).toBeEnabled();
      const room = await button.evaluate((element) => {
        const content = document.createRange();
        content.selectNodeContents(element);
        const [inner, outer] = [content.getBoundingClientRect(), element.getBoundingClientRect()];
        return { start: inner.left - outer.left, end: outer.right - inner.right, screen: window.innerWidth - outer.right };
      });
      expect(Math.min(room.start, room.end), `${language} at ${width}`).toBeGreaterThanOrEqual(4);
      expect(room.screen).toBeGreaterThanOrEqual(12);
    }
  }
});
