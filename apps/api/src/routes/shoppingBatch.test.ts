import type { ShoppingList } from "@risu/shared/shopping";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

const withIngredients = (...names: string[]) => ({ ingredientCategories: [{ ingredients: names.map((name) => ({ id: name, name, amount: 1, unit: "g" })) }] });

async function setup() {
  const anna = await createTestUser(test.ctx);
  const soup = await createRecipe(app, anna, { title: "Soup", ...withIngredients("leek", "potato") });
  const bread = await createRecipe(app, anna, { title: "Bread", ...withIngredients("flour", "yeast") });
  const pie = await createRecipe(app, anna, { title: "Pie", ...withIngredients("apple") });
  return { anna, soup, bread, pie };
}

const shown = (list: ShoppingList) => list.recipes.map((group) => [group.recipeTitle, group.amountMultiplier, group.partial, group.items.map((item) => `${item.name}${item.checked ? " (ticked)" : ""}`)]);

describe("POST /shopping-list/recipes/batch", () => {
  it("adds what is not there, completes a partial recipe, leaves the rest, and undoes exactly that", async () => {
    const { anna, soup, bread, pie } = await setup();
    await call(app, anna, "/shopping-list/recipes", { body: { recipeId: bread.id, ingredientIds: ["yeast"] } });
    const start = (await jsonOf(await call(app, anna, "/shopping-list/recipes", { body: { recipeId: pie.id, amountMultiplier: 3 } }))) as ShoppingList;
    const before = (await jsonOf(await call(app, anna, "/shopping-list/items/check", { body: { ids: [start.recipes[1].items[0].id], checked: true } }))) as ShoppingList;

    const response = await call(app, anna, "/shopping-list/recipes/batch", { body: { recipeIds: [soup.id, bread.id, pie.id] } });
    expect(response.status).toBe(201);
    const { list, added } = await jsonOf(response);
    expect(shown(list)).toEqual([["Bread", 1, false, ["yeast", "flour"]], ["Pie", 3, false, ["apple (ticked)"]], ["Soup", 1, false, ["leek", "potato"]]]);
    expect(list.version).toBe(before.version + 1);
    expect([added.groupIds.length, added.itemIds.length]).toEqual([1, 1]);

    const undone = await jsonOf(await call(app, anna, "/shopping-list/recipes/batch/undo", { body: added }));
    expect(undone.recipes).toEqual(before.recipes);
  });

  it("adds nothing when one of the recipes is gone", async () => {
    const { anna, soup } = await setup();
    const response = await call(app, anna, "/shopping-list/recipes/batch", { body: { recipeIds: [soup.id, "gone"] } });
    expect([response.status, (await jsonOf(response)).error]).toEqual([404, "recipes_gone"]);
    expect((await jsonOf(await call(app, anna, "/shopping-list"))).recipes).toEqual([]);
  });

  it("takes nothing off other people's lists", async () => {
    const { anna, soup } = await setup();
    const other = await createTestUser(test.ctx);
    const { added } = await jsonOf(await call(app, anna, "/shopping-list/recipes/batch", { body: { recipeIds: [soup.id] } }));
    await call(app, other, "/shopping-list/recipes/batch/undo", { body: added });
    expect((await jsonOf(await call(app, anna, "/shopping-list"))).recipes).toHaveLength(1);
  });
});
