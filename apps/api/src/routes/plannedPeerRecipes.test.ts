import type { CommunityRecipeSummary } from "@risu/shared/community";
import type { MealPlanEntry, MealPlanFillResult, MealPlanView, PlannedRecipeView } from "@risu/shared/mealPlan";
import type { TestUser } from "../test/authHelpers";
import type { TestNetwork, TestServer } from "../test/communityHelpers";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createPublicRecipe, updateRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { callAt, connect, createNetwork, discover } from "../test/communityHelpers";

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
});

describe("filling from other servers", () => {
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
});
