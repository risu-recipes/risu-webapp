import type { CommunityRecipeSummary } from "@risu/shared/community";
import type { MealPlanEntry, MealPlanFillResult, MealPlanView, PlannedRecipeView } from "@risu/shared/mealPlan";
import type { TestUser } from "../test/authHelpers";
import type { TestNetwork, TestServer } from "../test/communityHelpers";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { households, plannedRecipes } from "../db/schema";
import { createPublicRecipe, updateRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { callAt, connect, createNetwork, discover } from "../test/communityHelpers";
import { createHousehold } from "../test/householdHelpers";

const monday = "2027-01-04";
const wednesday = "2027-01-06";

let network: TestNetwork;
let jan: TestServer;
let mia: TestServer;
let anna: TestUser;
let tom: TestUser;
let dinner: string;

const at = (path: string, options: { method?: string; body?: unknown } = {}) => callAt(jan, anna, `/meal-plan${path}`, options);
const fill = async (): Promise<MealPlanFillResult> => jsonOf(await at("/fill", { body: { from: monday, to: wednesday } }));
const addRule = (more: Record<string, unknown> = {}) => at("/rules", { body: { name: "Dinners", slotIds: [dinner], weekdays: [1, 2, 3, 4, 5, 6, 7], includeDiscover: true, noRepeatDays: 30, ...more } });
const titlesOf = ({ entries }: MealPlanView) => entries.map(({ title }) => title).toSorted();
const lentils = { ingredientCategories: [{ name: "", ingredients: [{ id: "a", name: "Lentils", amount: 200, unit: "g" }] }] };
const withBacon = { ingredientCategories: [{ name: "", ingredients: [{ id: "a", name: "Bacon", amount: 200, unit: "g" }] }] };

async function listed(): Promise<CommunityRecipeSummary> {
  await network.settle();
  return (await discover(jan, anna)).items[0] as CommunityRecipeSummary;
}

const plan = ({ id, server }: CommunityRecipeSummary) => at("/entries", { body: { date: monday, slotId: dinner, recipeId: id, serverKey: server.key } });

beforeEach(async () => {
  network = createNetwork();
  jan = await network.add("jan");
  mia = await network.add("mia");
  anna = await createTestUser(jan.ctx);
  tom = await createTestUser(mia.ctx, { email: "tom@example.org" });
  await connect(network, [jan, mia]);
  const view: MealPlanView = await jsonOf(await at(`?from=${monday}&to=${wednesday}`));
  dinner = view.plan.slots.find(({ key }) => key === "dinner")!.id;
  const { rules } = await jsonOf(await at("/rules"));
  for (const { id } of rules) await at(`/rules/${id}`, { method: "DELETE" });
});

afterEach(() => network.cleanup());

describe("planning a recipe of another server", () => {
  it("keeps it whole, also when its owner deletes it or the server is gone", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen", { amountsTo: { amount: 2, unit: "" }, ...lentils });
    const { copy, recipe: shown }: MealPlanEntry = await jsonOf(await plan(await listed()));
    expect(shown).toMatchObject({ title: "Miso ramen", servings: 2, hasCover: false, coverThumbUrl: null });
    await callAt(mia, tom, `/recipes/${recipe.id}`, { method: "DELETE" });
    await network.settle();
    network.setOffline(mia);
    const opened: PlannedRecipeView = await jsonOf(await at(`/recipes/${copy!.id}`));
    expect(opened).toMatchObject({ title: "Miso ramen", server: { name: "mia's kitchen" }, isInDiscover: false, ingredientCategories: [{ ingredients: [{ name: "Lentils" }] }] });
    expect((await at(`/recipes/${copy!.id}/copy`, { method: "POST" })).status).toBe(201);
  });

  it("says so when the server does not answer, and changes nothing", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    const recipe = await listed();
    await at("/entries", { body: { date: monday, slotId: dinner, title: "Leftovers" } });
    network.setOffline(mia);
    const response = await plan(recipe);
    expect([response.status, (await jsonOf(response)).error]).toEqual([502, "server_unreachable"]);
    expect(titlesOf(await jsonOf(await at(`?from=${monday}&to=${wednesday}`)))).toEqual(["Leftovers"]);
  });

  it("asks the server only for pictures the recipe has", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    const { copy }: MealPlanEntry = await jsonOf(await plan(await listed()));
    const asked = network.requests.length;
    for (const picture of ["cover", "steps/nothing", `steps/${encodeURIComponent("../../../../info")}`]) {
      expect((await at(`/recipes/${copy!.id}/images/${picture}`)).status).toBe(404);
    }
    expect(network.requests.slice(asked)).toEqual([]);
  });

  it("plans nothing when the slot went away or the person joined a household while the server was asked", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    const recipe = await listed();
    const { plan: before }: MealPlanView = await jsonOf(await at(`?from=${monday}&to=${wednesday}`));
    const meanwhile = (act: () => unknown) => network.answerWith(async ({ pathname }, pass) => {
      if (pathname.endsWith(`/recipes/${recipe.id}`)) await act();
      return pass();
    });
    meanwhile(() => createHousehold(jan.ctx, [anna]));
    expect((await plan(recipe)).status).toBe(409);
    expect(jan.ctx.db.select().from(plannedRecipes).all()).toEqual([]);
    jan.ctx.db.delete(households).run();
    meanwhile(() => at("/slots", { method: "PUT", body: { slots: before.slots.filter(({ id }) => id !== dinner).map(({ id, name }) => ({ id, name })) } }));
    expect((await plan(recipe)).status).toBe(400);
  });
});

describe("filling from other servers", () => {
  it("asks for a few recipes at a time, and not again a server that did not answer", async () => {
    for (let index = 0; index < 20; index++) await createPublicRecipe(mia.app, tom, `Soup ${index}`);
    await network.settle();
    await addRule();
    const twentyDays = () => at("/fill", { body: { from: monday, to: "2027-01-23" } });
    let [open, most] = [0, 0];
    network.answerWith(async (_url, pass) => {
      most = Math.max(most, ++open);
      await Bun.sleep(1);
      const answer = await pass();
      open--;
      return answer;
    });
    const { entries }: MealPlanFillResult = await jsonOf(await twentyDays());
    expect(entries).toHaveLength(20);
    expect(most).toBeLessThanOrEqual(8);
    for (const { id } of entries) await at(`/entries/${id}`, { method: "DELETE" });
    network.setOffline(mia);
    const asked = network.requests.length;
    expect(((await jsonOf(await twentyDays())) as MealPlanFillResult).filled).toBe(0);
    expect(network.requests.length - asked).toBeLessThanOrEqual(8);
  });

  it("picks something else when a recipe is gone or its server does not answer", async () => {
    const gone = await createPublicRecipe(mia.app, tom, "Miso ramen");
    await createPublicRecipe(mia.app, tom, "Curry");
    await createPublicRecipe(jan.app, jan.admin, "Pho");
    await network.settle();
    await callAt(mia, tom, `/recipes/${gone.id}`, { method: "DELETE" });
    await addRule();
    expect(titlesOf(await fill())).toEqual(["Curry", "Pho"]);
    const { entries } = await fill();
    for (const { id } of entries) await at(`/entries/${id}`, { method: "DELETE" });
    network.setOffline(mia);
    expect(titlesOf(await fill())).toEqual(["Pho"]);
  });

  it("checks diets against the recipe of now, not only the list", async () => {
    const changed = await createPublicRecipe(mia.app, tom, "Lentil soup", lentils);
    await createPublicRecipe(mia.app, tom, "Dal", lentils);
    await network.settle();
    await updateRecipe(mia.app, tom, changed, withBacon);
    await callAt(jan, anna, "/me/dietary-needs", { method: "PUT", body: { diet: "vegan", avoids: [] } });
    await addRule();
    expect(titlesOf(await fill())).toEqual(["Dal"]);
  });

  it("skips what turns out not to suit somebody, unless the list said so already", async () => {
    const changed = await createPublicRecipe(mia.app, tom, "Lentil soup", lentils);
    const known = await createPublicRecipe(mia.app, tom, "Carbonara", withBacon);
    const { server } = await listed();
    await updateRecipe(mia.app, tom, changed, withBacon);
    await callAt(jan, anna, "/me/dietary-needs", { method: "PUT", body: { diet: "vegan", avoids: [] } });
    const meals = [changed, known].map(({ id }, index) => ({ date: [monday, wednesday][index], slotId: dinner, recipeId: id, serverKey: server.key, replaces: null }));
    expect(await jsonOf(await at("/meals", { body: { meals } }))).toMatchObject({ added: 1, skipped: 1 });
    expect(titlesOf(await jsonOf(await at(`?from=${monday}&to=${wednesday}`)))).toEqual(["Carbonara"]);
  });
});
