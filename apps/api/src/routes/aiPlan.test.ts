import type { AiPlanAnswer } from "@risu/shared/ai";
import type { AddMealsResult, MealPlanEntry, MealPlanRule, MealPlanView } from "@risu/shared/mealPlan";
import type { TestUser } from "../test/authHelpers";
import type { FakeAi } from "../test/fakeAi";
import type { SourceNetwork } from "../test/sourceHelpers";
import { addDays } from "@risu/shared/calendarDate";
import { theMealDbKey } from "@risu/shared/source";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { mealPlanEntries, plannedRecipes, recipes } from "../db/schema";
import { call, createPublicRecipe, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { aiSettings, createFakeAi } from "../test/fakeAi";
import { createHousehold, leaveHousehold } from "../test/householdHelpers";
import { createSourceNetwork, mealOf } from "../test/sourceHelpers";

let ai: FakeAi;
let network: SourceNetwork;
let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;
let admin: TestUser;
let anna: TestUser;
let ben: TestUser;
let stranger: TestUser;
let today: string;
let lunch: string;
let dinner: string;

async function ok<T>(user: TestUser, path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await call(app, user, path, { method, body });
  expect(response.status).toBeLessThan(300);
  return response.status === 204 ? (undefined as T) : jsonOf(response);
}

const week = (user: TestUser) => ok<MealPlanView>(user, `/meal-plan?from=${today}&to=${addDays(today, 6)}`);
const titles = async (user: TestUser) => (await week(user)).entries.map(({ title }) => title);

beforeEach(async () => {
  ai = createFakeAi();
  network = createSourceNetwork();
  test = createTestContext({}, {}, {}, network.deps, ai.deps);
  app = createApp(test.ctx);
  admin = await createTestUser(test.ctx, { role: "admin" });
  anna = await createTestUser(test.ctx);
  ben = await createTestUser(test.ctx);
  stranger = await createTestUser(test.ctx);
  createHousehold(test.ctx, [anna, ben]);
  await ok(admin, "/admin/ai", "PUT", aiSettings());
  ai.calls.length = 0;
  today = (await ok<MealPlanView>(anna, "/meal-plan?from=2027-01-01&to=2027-01-01")).plan.today;
  const { slots } = (await week(anna)).plan;
  [lunch, dinner] = ["lunch", "dinner"].map((key) => slots.find((slot) => slot.key === key)!.id);
  for (const { id } of (await ok<{ rules: MealPlanRule[] }>(anna, "/meal-plan/rules")).rules) await ok(anna, `/meal-plan/rules/${id}`, "DELETE");
});

afterEach(() => test.cleanup());

const options = (changes: object = {}) => ({ days: 2, slotIds: [dinner], followRules: true, includeDiscover: false, fromScratch: false, ...changes });
const ask = (user: TestUser | undefined, changes: object = {}) => call(app, user, "/ai/plan", { body: options(changes) });
async function suggest(changes: object = {}, user = anna): Promise<AiPlanAnswer> {
  const response = await ask(user, changes);
  expect(response.status).toBe(200);
  return jsonOf(response);
}
const errorOf = async (response: Response) => [response.status, (await jsonOf(response)).error];
const used = async () => (await jsonOf(await call(app, anna, "/ai"))).used;

const sent = (index = -1) => {
  const text = ai.calls.at(index)!.body.input.at(-1).content.map((part: { text: string }) => part.text).join("\n") as string;
  const read = (tag: string) => JSON.parse(new RegExp(`<${tag}>\n(.*)\n</${tag}>`).exec(text)?.[1] ?? "null");
  return { text, recipes: (read("recipes") ?? []) as { number: number; title: string }[], slots: read("slots"), planned: read("planned"), suggestion: read("suggestion") };
};

/** Answers with recipes by title: the numbers are only known once the app asks */
function willSuggest(meals: Record<number, string[]>, text = "Here you go.") {
  ai.willRespond(() => {
    const { recipes: offered } = sent();
    const numbers = (names: string[]) => names.map((name) => offered.find(({ title }) => title === name)?.number ?? 999);
    const answer = { text, meals: Object.entries(meals).map(([slot, names]) => ({ slot: Number(slot), recipes: numbers(names) })) };
    return Response.json({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(answer) }] }] });
  });
}
const optionsOf = ({ meals }: AiPlanAnswer) => meals.map(({ options }) => options.map(({ title }) => title));

const shared = (title: string, ingredient = "Leek", user = anna) => createRecipe(app, user, { title, visibility: "household", ingredientCategories: [{ name: "", ingredients: [{ id: "i", name: ingredient, amount: 100, unit: "g" }] }] });
const addSource = () => ok(admin, "/admin/sources", "POST", { kind: "themealdb", apiKey: "goodkey" });
const planText = (title: string, day = 0) => ok<MealPlanEntry>(anna, "/meal-plan/entries", "POST", { date: addDays(today, day), slotId: dinner, title });

describe("POST /api/v1/ai/plan", () => {
  it("is only for people who may use AI, and for slots of their plan", async () => {
    await shared("Soup");
    expect((await ask(undefined)).status).toBe(401);
    expect(await errorOf(await ask(stranger))).toEqual([400, "validation_failed"]);
    for (const changes of [{ days: 0 }, { days: 15 }, { slotIds: [] }, { messages: [{ role: "assistant", text: "Hi" }] }]) expect((await ask(anna, changes)).status).toBe(400);
    await ok(admin, "/admin/ai", "PUT", aiSettings({ access: "selected", userIds: [ben.id] }));
    ai.calls.length = 0;
    expect(await errorOf(await ask(anna))).toEqual([409, "ai_unavailable"]);
    expect(ai.calls).toHaveLength(0);
  });

  it("suggests recipes to swap between, plans nothing and counts as one request", async () => {
    await Promise.all(["Soup", "Pasta", "Salad"].map((title) => shared(title)));
    willSuggest({ 1: ["Soup", "Pasta"], 2: ["Soup", "Salad"] }, " All quick. ");
    const answer = await suggest({ messages: [{ role: "user", text: "Quick please" }] });
    expect(answer).toMatchObject({ text: "All quick.", unfilled: 0, meals: [{ date: today, slotId: dinner, replaces: null }, { date: addDays(today, 1), slotId: dinner, replaces: null }] });
    expect(optionsOf(answer)).toEqual([["Soup", "Pasta"], ["Salad"]]);
    expect(sent().text).toEndWith("Quick please");
    expect(sent().slots).toMatchObject([{ slot: 1, date: today, meal: "Dinner" }, { slot: 2 }]);
    expect(await titles(anna)).toEqual([]);
    expect(await used()).toBe(1);
  });

  it("fills only free meals, or starts from scratch and says what it replaces", async () => {
    await shared("Soup");
    const entry = await planText("Leftovers");
    willSuggest({ 1: ["Soup"] });
    expect((await suggest()).meals).toMatchObject([{ date: addDays(today, 1), replaces: null }]);
    expect(sent().planned).toEqual([{ date: today, meal: "Dinner", title: "Leftovers" }]);
    willSuggest({ 1: ["Soup"], 2: [] });
    expect(await suggest({ fromScratch: true })).toMatchObject({ unfilled: 1, meals: [{ date: today, replaces: { entryId: entry.id, title: "Leftovers" } }] });
    expect(sent().planned).toBeNull();
  });

  it("does not ask when there is nothing to fill or no recipe for it", async () => {
    expect(await errorOf(await ask(anna))).toEqual([409, "plan_without_recipes"]);
    await shared("Beef stew", "Beef");
    await ok(ben, "/me/dietary-needs", "PUT", { diet: "vegetarian", avoids: [] });
    expect(await errorOf(await ask(anna))).toEqual([409, "plan_no_recipes"]);
    await shared("Soup");
    await planText("Leftovers");
    expect(await errorOf(await ask(anna, { days: 1 }))).toEqual([409, "plan_nothing_to_fill"]);
    expect(ai.calls).toHaveLength(0);
    expect(await used()).toBe(0);
  });

  it("never offers what somebody in the plan can't eat, even without the rules, and tells the AI nothing about it", async () => {
    await shared("Beef stew", "Beef");
    await shared("Soup");
    await ok(ben, "/me/dietary-needs", "PUT", { diet: "vegetarian", avoids: ["peanuts"] });
    willSuggest({ 1: ["Beef stew", "Soup"] });
    expect(optionsOf(await suggest({ followRules: false }))).toEqual([["Soup"]]);
    const everything = JSON.stringify(ai.calls.at(-1)!.body);
    for (const word of ["Beef stew", "vegetarian", "peanut", "allerg", "diet", ben.id, ben.username]) expect(everything).not.toContain(word);
  });

  it("offers only what everyone in the plan may read", async () => {
    await shared("Soup");
    await createRecipe(app, ben, { title: "Secret cake" });
    await createPublicRecipe(app, stranger, "Public pie");
    willSuggest({ 1: ["Soup"] });
    await suggest();
    expect(sent().recipes.map(({ title }) => title)).toEqual(["Soup"]);
    willSuggest({ 1: ["Public pie"] });
    expect(optionsOf(await suggest({ includeDiscover: true }))).toEqual([["Public pie"]]);
  });

  it("picks from a source only with Discover", async () => {
    await addSource();
    expect(await errorOf(await ask(anna))).toEqual([409, "plan_without_recipes"]);
    willSuggest({ 1: ["Beef pie"] });
    expect((await suggest({ includeDiscover: true })).meals).toMatchObject([{ options: [{ id: "1", title: "Beef pie", server: { key: theMealDbKey } }] }]);
  });

  it("follows the rules, or not", async () => {
    await shared("Soup");
    const slow = await createRecipe(app, anna, { title: "Roast", visibility: "household", prepTime: 3600, cookingTime: 7200 });
    await ok(anna, "/meal-plan/rules", "POST", { name: "Weekly", slotIds: [dinner], weekdays: [1, 2, 3, 4, 5, 6, 7], noRepeatDays: 7 });
    await ok(anna, "/meal-plan/entries", "POST", { date: addDays(today, 3), slotId: dinner, recipeId: slow.id });
    willSuggest({ 1: ["Soup"], 2: ["Soup"] });
    expect(await suggest()).toMatchObject({ meals: [{ date: today }], unfilled: 1 });
    expect(sent().recipes.map(({ title }) => title)).toEqual(["Soup"]);
    willSuggest({ 1: ["Roast"], 2: ["Soup"] });
    expect(optionsOf(await suggest({ followRules: false }))).toEqual([["Roast"], ["Soup"]]);
  });

  it("does not count an answer without a usable recipe", async () => {
    await shared("Soup");
    willSuggest({ 1: ["Invented"] });
    expect(await errorOf(await ask(anna))).toEqual([422, "ai_failed"]);
    expect(await used()).toBe(0);
  });

  it("changes only what the person asks for", async () => {
    const [soup] = [await shared("Soup"), await shared("Pasta"), await shared("Salad")];
    const pasta = (await ok<{ items: { id: string; title: string }[] }>(anna, "/recipes")).items.find(({ title }) => title === "Pasta")!;
    const current = [{ date: today, slotId: dinner, recipeId: soup.id }, { date: addDays(today, 1), slotId: dinner, recipeId: pasta.id }];
    willSuggest({ 2: ["Salad"] });
    const messages = [{ role: "user", text: "" }, { role: "assistant", text: "Here you go." }, { role: "user", text: "Something else tomorrow" }];
    expect(optionsOf(await suggest({ current, messages }))).toEqual([["Soup"], ["Salad"]]);
    const numberOf = (title: string) => sent().recipes.find((recipe) => recipe.title === title)!.number;
    expect(sent().suggestion).toEqual([{ slot: 1, recipe: numberOf("Soup") }, { slot: 2, recipe: numberOf("Pasta") }]);
  });

  it("goes on without a slot that was removed since", async () => {
    await shared("Soup");
    const { slots } = (await week(anna)).plan;
    await ok(ben, "/meal-plan/slots", "PUT", { slots: slots.filter(({ id }) => id !== lunch).map(({ id, name }) => ({ id, name })) });
    willSuggest({ 1: ["Soup"] });
    expect((await suggest({ days: 1, slotIds: [lunch, dinner] })).meals).toMatchObject([{ slotId: dinner }]);
    expect(sent().slots).toHaveLength(1);
    expect(await errorOf(await ask(anna, { slotIds: [lunch] }))).toEqual([400, "validation_failed"]);
  });
});

describe("POST /api/v1/meal-plan/meals", () => {
  const add = (user: TestUser, meals: object[]) => ok<AddMealsResult>(user, "/meal-plan/meals", "POST", { meals });
  const undo = (user: TestUser, undoId: string | null) => call(app, user, "/meal-plan/meals/undo", { body: { undoId } });
  const meal = (recipeId: string, day = 0, more: object = {}) => ({ date: addDays(today, day), slotId: dinner, recipeId, replaces: null, ...more });
  const heldBy = ({ id, title }: MealPlanEntry) => ({ entryId: id, title });
  const rows = () => test.ctx.db.select().from(mealPlanEntries).all().map(({ updatedAt: _updatedAt, ...row }) => row);

  it("adds them for everyone in the plan and takes them out again", async () => {
    const soup = await shared("Soup");
    expect((await call(app, undefined, "/meal-plan/meals", { body: { meals: [meal(soup.id)] } })).status).toBe(401);
    expect((await call(app, anna, "/meal-plan/meals", { body: { meals: [meal(soup.id), meal(soup.id)] } })).status).toBe(400);
    const result = await add(anna, [meal(soup.id), meal(soup.id, 1)]);
    expect(result).toEqual({ added: 2, skipped: 0, undoId: expect.any(String) });
    expect((await week(ben)).entries).toMatchObject([{ title: "Soup", source: { type: "manual" }, addedBy: { userId: anna.id } }, { title: "Soup" }]);
    expect((await undo(ben, result.undoId)).status).toBe(404);
    expect((await undo(anna, result.undoId)).status).toBe(204);
    expect(await titles(anna)).toEqual([]);
    expect((await undo(anna, result.undoId)).status).toBe(404);
  });

  it("skips slots that changed, unknown slots and recipes not everyone may read", async () => {
    const soup = await shared("Soup");
    const secret = await createRecipe(app, ben, { title: "Secret cake" });
    const taken = await planText("Leftovers");
    const free = await planText("Gone", 1);
    await ok(anna, `/meal-plan/entries/${free.id}`, "DELETE");
    expect(await add(anna, [meal(soup.id), meal(soup.id, 1, { replaces: { entryId: free.id, title: "Gone" } }), meal(secret.id, 2), meal("nothing", 3), meal("a/b", 4), meal(soup.id, 5, { slotId: "other" })])).toEqual({ added: 0, skipped: 6, undoId: null });
    expect(await add(ben, [meal(secret.id, 2)])).toMatchObject({ added: 0 });
    const replaces = { entryId: taken.id, title: "Leftovers" };
    await ok(ben, `/meal-plan/entries/${taken.id}`, "PATCH", { title: "Birthday cake" });
    expect(await add(anna, [meal(soup.id, 0, { replaces })])).toMatchObject({ added: 0, skipped: 1 });
    expect(await titles(anna)).toEqual(["Birthday cake"]);
    expect(await add(anna, [meal(soup.id, 0, { replaces: { ...replaces, title: "Birthday cake" } })])).toMatchObject({ added: 1 });
    expect(await add(stranger, [meal(soup.id)])).toMatchObject({ added: 0 });
    expect(await titles(anna)).toEqual(["Soup"]);
  });

  it("brings the old plan back as it was, also emptied slots and copies", async () => {
    await addSource();
    const soup = await shared("Soup");
    const pie = await ok<MealPlanEntry>(anna, "/meal-plan/entries", "POST", { date: today, slotId: dinner, recipeId: "1", serverKey: theMealDbKey, servings: 3, note: "Double" });
    const emptied = await planText("Gone", 1);
    await ok(anna, `/meal-plan/entries/${emptied.id}`, "DELETE");
    const [before, copies] = [rows(), test.ctx.db.select().from(plannedRecipes).all()];
    const { undoId } = await add(ben, [meal(soup.id, 0, { replaces: heldBy(pie) }), meal(soup.id, 1), meal("2", 2, { serverKey: theMealDbKey })]);
    expect((await week(anna)).entries).toMatchObject([{ title: "Soup" }, { title: "Soup" }, { title: "Corned beef", copy: { recipeId: "2" } }]);
    expect(test.ctx.db.select().from(plannedRecipes).all()).toMatchObject([{ recipeId: "2" }]);
    expect((await undo(ben, undoId)).status).toBe(204);
    expect(rows()).toEqual(expect.arrayContaining(before));
    expect(rows()).toHaveLength(before.length);
    expect(test.ctx.db.select().from(plannedRecipes).all()).toEqual(copies);
    expect(await add(ben, [meal(soup.id, 0, { replaces: heldBy(pie) })])).toMatchObject({ added: 1 });
    expect((await week(anna)).entries).toMatchObject([{ title: "Soup" }]);
  });

  it("keeps the newest few to undo of each person", async () => {
    const soup = await shared("Soup");
    const first = await add(ben, [meal(soup.id)]);
    const own: AddMealsResult[] = [];
    for (let day = 1; day <= 11; day++) own.push(await add(anna, [meal(soup.id, day)]));
    expect((await undo(anna, own[0].undoId)).status).toBe(404);
    expect((await undo(anna, own[1].undoId)).status).toBe(204);
    expect((await undo(ben, first.undoId)).status).toBe(204);
  });

  it("uses the copy the plan made meanwhile", async () => {
    await addSource();
    const soup = await shared("Soup");
    const pie = await ok<MealPlanEntry>(anna, "/meal-plan/entries", "POST", { date: today, slotId: dinner, recipeId: "1", serverKey: theMealDbKey });
    const { undoId } = await add(anna, [meal(soup.id, 0, { replaces: heldBy(pie) })]);
    const again = await ok<MealPlanEntry>(anna, "/meal-plan/entries", "POST", { date: today, slotId: lunch, recipeId: "1", serverKey: theMealDbKey });
    await undo(anna, undoId);
    expect((await week(anna)).entries.map(({ copy }) => copy?.id)).toEqual([again.copy!.id, again.copy!.id]);
  });

  it("leaves meals alone that somebody changed since", async () => {
    const [soup, pasta] = [await shared("Soup"), await shared("Pasta")];
    const { undoId } = await add(anna, [0, 1, 2, 3].map((day) => meal(soup.id, day)));
    const { entries } = await week(anna);
    await ok(ben, `/meal-plan/entries/${entries[0].id}`, "PATCH", { recipeId: pasta.id });
    await ok(ben, `/meal-plan/entries/${entries[1].id}`, "PATCH", { note: "Double" });
    await ok(ben, `/meal-plan/entries/${entries[2].id}`, "DELETE");
    await undo(anna, undoId);
    expect(await titles(anna)).toEqual(["Pasta", "Soup"]);
  });

  it("does not undo in another plan", async () => {
    const soup = await shared("Soup");
    const { undoId } = await add(ben, [meal(soup.id)]);
    leaveHousehold(test.ctx, ben);
    expect((await undo(ben, undoId)).status).toBe(404);
    expect(await titles(anna)).toEqual(["Soup"]);
  });

  it("skips a recipe from elsewhere that is gone", async () => {
    await addSource();
    expect(await add(anna, [meal("999", 0, { serverKey: theMealDbKey }), meal("1", 1, { serverKey: theMealDbKey })])).toMatchObject({ added: 1, skipped: 1 });
    network.meals.list = [mealOf("1", "Beef pie")];
    expect(await titles(anna)).toEqual(["Beef pie"]);
  });

  it("keeps the title of a recipe that is deleted later", async () => {
    const soup = await shared("Soup");
    await add(anna, [meal(soup.id)]);
    test.ctx.db.delete(recipes).where(eq(recipes.id, soup.id)).run();
    expect((await week(anna)).entries).toMatchObject([{ title: "Soup", available: false }]);
  });
});
