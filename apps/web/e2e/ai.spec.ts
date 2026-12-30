import type { AiServer } from "./support/aiServer";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { aiRecipe, startAiServer } from "./support/aiServer";
import { adminApi } from "./support/api";
import { E2E_FIXTURE_PORT } from "./support/e2eEnv";
import { solidPng } from "./support/png";
import { chooseHowToAdd, signInThroughUi } from "./support/ui";

let ai: AiServer;

test.beforeAll(async () => {
  ai = await startAiServer(E2E_FIXTURE_PORT);
});

test.afterAll(async () => {
  await (await adminApi()).delete("/api/v1/admin/ai");
  await ai.close();
});

/** Steps have ids in a chat */
const chatRecipe = { ...aiRecipe, stepGroups: aiRecipe.stepGroups.map((group) => ({ ...group, steps: group.steps.map((step, index) => ({ ...step, id: `n${index}` })) })) };
const chatAnswer = { text: "", search: null, calls: [], found: [], isNewRecipe: false, recipe: null };

test("an admin turns AI on, and a photo becomes a recipe", async ({ page }) => {
  const api = await adminApi();
  await signInThroughUi(page, admin.email, admin.password);

  await test.step("without a key, the page has the instructions for an own AI chat", async () => {
    await chooseHowToAdd(page, "Import with AI");
    await expect(page).toHaveURL(/\/add-recipe\/ai$/);
    await expect(page.getByRole("button", { name: "Copy instructions" })).toBeVisible();
  });

  await test.step("the admin sets up an own server", async () => {
    await page.goto("/admin");
    await page.getByRole("option", { name: /AI assistant/ }).click();
    await page.getByRole("button", { name: /Provider/ }).click();
    await page.getByRole("option", { name: "Own address" }).click();
    await page.getByRole("textbox", { name: "Address" }).fill(ai.address);
    await page.getByRole("button", { name: /Model/ }).click();
    await page.getByRole("option", { name: "test-model" }).click();
    await page.getByRole("button", { name: "Test and turn on" }).click();
    await expect(page.getByRole("button", { name: "Remove key" })).toBeVisible();
    await expect(page.getByRole("switch", { name: "AI assistant" })).toBeChecked();
  });

  await test.step("a photo is read into the editor and saved", async () => {
    ai.answers.push({ recipe: null, problem: "The photo is too blurry.", estimated: [] }, { recipe: aiRecipe, problem: "", estimated: ["times"] });
    await page.goto("/add-recipe/ai");
    await page.locator("input[multiple]").setInputFiles({ name: "page.png", mimeType: "image/png", buffer: solidPng() });
    await expect(page.getByRole("img", { name: "Page 1" })).toBeVisible();
    await page.getByRole("button", { name: "Create recipe" }).click();
    await expect(page.getByText("The photo is too blurry.")).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByRole("button", { name: "Create recipe" }).click();
    await expect(page.getByLabel("Title")).toHaveValue(aiRecipe.title);
    await expect(page.getByText(/Estimated by AI/)).toBeVisible();
    expect(ai.questions.at(-1)).toContain("data:image/jpeg;base64,");
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
    await expect(page.getByRole("heading", { name: aiRecipe.title })).toBeVisible();
    await expect(page.getByText("Brown lentils")).toBeVisible();
    await api.delete(`/api/v1/recipes/${new URL(page.url()).pathname.split("/")[2]}`);
  });

  await test.step("both answers count for the month", async () => {
    await page.goto("/admin/ai");
    await expect(page.getByRole("listitem").filter({ hasText: "2" })).toBeVisible();
  });
});

test("the AI writes a recipe in the chat and changes it", async ({ page }) => {
  const api = await adminApi();
  const settings = { provider: "custom", address: ai.address, model: "test-model", enabled: true };
  expect((await api.put("/api/v1/admin/ai", { data: settings })).ok()).toBe(true);
  await signInThroughUi(page, admin.email, admin.password);

  await test.step("writes a recipe, which is saved from its card", async () => {
    ai.answers.push({ ...chatAnswer, text: "How about lentils?", isNewRecipe: true, recipe: chatRecipe });
    await page.getByRole("link", { name: "AI chat" }).click();
    await page.getByRole("textbox", { name: "Message" }).fill("Something warm");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("How about lentils?")).toBeVisible();
    await page.getByRole("button", { name: "Save recipe" }).click();
    await page.getByRole("link", { name: "Open recipe" }).click();
    await expect(page.getByText("Brown lentils")).toBeVisible();
  });

  await test.step("changes the saved recipe after a look at the changes", async () => {
    const [group] = chatRecipe.ingredientGroups;
    const ingredients = [{ ...group!.ingredients[0]!, id: "i1", name: "Red lentils", amount: 200 }, { ...group!.ingredients[1]!, id: "i2" }];
    const steps = chatRecipe.stepGroups[0]!.steps.map((step, index) => ({ ...step, id: `s${index + 1}`, ingredientIds: [index === 0 ? "i2" : "i1"] }));
    ai.answers.push({ ...chatAnswer, text: "Red lentils cook faster.", recipe: { ...chatRecipe, ingredientGroups: [{ name: "", ingredients }], stepGroups: [{ name: "", steps }] } });
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("option", { name: "Edit with AI" }).click();
    await page.getByRole("textbox", { name: "Message" }).fill("Make it faster");
    await page.keyboard.press("Enter");
    await expect(page.getByText("200 g Red lentils")).toBeVisible();
    await expect(page.getByText("250 g Brown lentils")).toBeVisible();
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.getByRole("link", { name: "Open recipe" }).last().click();
    await expect(page.getByText("Red lentils")).toBeVisible();
    await api.delete(`/api/v1/recipes/${new URL(page.url()).pathname.split("/")[2]}`);
  });
});

test("the AI fills the meal plan, and undo brings the old plan back", async ({ page }) => {
  const api = await adminApi();
  const settings = { provider: "custom", address: ai.address, model: "test-model", enabled: true };
  expect((await api.put("/api/v1/admin/ai", { data: settings })).ok()).toBe(true);
  const titles = ["Spinach omelette", "Tomato soup"];
  const ids: string[] = [];
  for (const title of titles) ids.push(((await (await api.post("/api/v1/recipes", { data: { title, language: "en" } })).json()) as { id: string }).id);
  await signInThroughUi(page, admin.email, admin.password);

  await test.step("the options are sent with a wish", async () => {
    await page.goto("/meal-plan");
    await page.getByRole("button", { name: "Fill", exact: true }).click();
    await page.getByRole("option", { name: /Fill with AI/ }).click();
    await expect(page.getByRole("heading", { name: "Fill the plan" })).toBeVisible();
    for (const meal of ["Breakfast", "Lunch"]) await page.getByRole("button", { name: meal }).click();
    await page.getByText("Follow my rules").click();
    await expect(page.getByRole("switch", { name: "Follow my rules" })).not.toBeChecked();
    ai.answers.push({ text: "The spinach goes first.", meals: [{ slot: 1, recipes: [1, 2] }] });
    await page.getByRole("textbox", { name: "Message" }).fill("Use up the spinach");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("The spinach goes first.")).toBeVisible();
    for (const title of titles) expect(ai.questions.at(-1)).toContain(title);
  });

  await test.step("nothing is planned before the tap, and undo takes it back", async () => {
    const planned = async () => ((await (await api.get("/api/v1/meal-plan?from=2020-01-01&to=2020-01-02")).json()) as { plan: { version: number; today: string } }).plan;
    const { today } = await planned();
    const titlesToday = async () => ((await (await api.get(`/api/v1/meal-plan?from=${today}&to=${today}`)).json()) as { entries: { title: string }[] }).entries.map(({ title }) => title);
    const before = await titlesToday();
    await page.getByRole("button", { name: /^Another recipe instead of/ }).click();
    expect(await titlesToday()).toEqual(before);
    await page.getByRole("button", { name: "Add 1 meal to plan" }).click();
    await expect(page.getByRole("link", { name: "Open meal plan" })).toBeVisible();
    expect(await titlesToday()).toHaveLength(before.length + 1);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("button", { name: "Add 1 meal to plan" })).toBeVisible();
    expect(await titlesToday()).toEqual(before);
  });

  for (const id of ids) await api.delete(`/api/v1/recipes/${id}`);
});

test("the AI chat suggests changes to the shopping list and the meal plan, and makes them after a tap", async ({ page }) => {
  const api = await adminApi();
  const settings = { provider: "custom", address: ai.address, model: "test-model", enabled: true };
  expect((await api.put("/api/v1/admin/ai", { data: settings })).ok()).toBe(true);
  const ask = async (text: string, ...answers: { calls: { tool: string; input: object }[]; text: string }[]) => {
    ai.answers.push(...answers.map((answer) => ({ ...chatAnswer, ...answer, calls: answer.calls.map(({ tool, input }) => ({ tool, input: JSON.stringify(input) })) })));
    await page.getByRole("textbox", { name: "Message" }).fill(text);
    await page.getByRole("button", { name: "Send" }).click();
  };
  const listed = async () => ((await (await api.get("/api/v1/shopping-list")).json()) as { manual: { id: string; name: string }[] }).manual.filter(({ name }) => name === "Oat milk");
  // Far away from the other tests, on a Friday and a Saturday
  const [friday, saturday] = ["2031-03-07", "2031-03-08"];
  const meals = async () => ((await (await api.get(`/api/v1/meal-plan?from=${friday}&to=${saturday}`)).json()) as { plan: { slots: { id: string }[] }; entries: { id: string; date: string; title: string }[] });
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/ai-chat");

  await test.step("an item is on the list after a tap", async () => {
    await ask("Add oat milk", { text: "One thing for your list.", calls: [{ tool: "add_shopping_items", input: { items: [{ name: "Oat milk", amount: 2, unit: "l" }] } }] });
    const card = page.getByRole("group", { name: "Add to shopping list" });
    await expect(card.getByText("2 l Oat milk")).toBeVisible();
    expect(await listed()).toEqual([]);
    await card.getByRole("button", { name: "Add" }).click();
    await expect(card.getByRole("status")).toHaveText("On your shopping list");
    expect(await listed()).toHaveLength(1);
    await api.delete(`/api/v1/shopping-list/items/${(await listed())[0]!.id}`);
  });

  await test.step("a planned meal is found and moved", async () => {
    const slotId = (await meals()).plan.slots[0]!.id;
    expect((await api.post("/api/v1/meal-plan/entries", { data: { date: friday, slotId, title: "Pasta" } })).ok()).toBe(true);
    await ask("Move Friday's pasta to Saturday", { text: "", calls: [{ tool: "get_meal_plan", input: { from: friday, to: saturday } }] }, { text: "Like this?", calls: [{ tool: "move_meal_plan_entry", input: { id: "meal1", date: saturday } }] });
    const card = page.getByRole("group", { name: "Move in the meal plan" });
    await expect(card.getByText("Pasta")).toBeVisible();
    await card.getByRole("button", { name: "Move" }).click();
    await expect(card.getByRole("link", { name: "Open meal plan" })).toBeVisible();
    const { entries } = await meals();
    expect(entries.map(({ date, title }) => [date, title])).toEqual([[saturday, "Pasta"]]);
    await api.delete(`/api/v1/meal-plan/entries/${entries[0]!.id}`);
  });
});
