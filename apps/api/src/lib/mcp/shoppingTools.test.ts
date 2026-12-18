import type { ShoppingList, ShoppingRemoval } from "@risu/shared/shopping";
import type { TestUser } from "../../test/mcpHelpers";
import { describe, expect, it } from "bun:test";
import { createTestUser, jsonOf, request } from "../../test/authHelpers";
import { recipeBody, useMcpTestApp } from "../../test/mcpHelpers";

const mcp = useMcpTestApp();
const { toolData, toolError } = mcp;

const allItems = (list: ShoppingList) => [...list.recipes.flatMap((group) => group.items), ...list.manual];

async function listWithRecipe(secret: string) {
  await toolData(secret, "add_shopping_items", { items: [{ name: "Milk", amount: 1, unit: "l" }] });
  const { id } = await toolData<{ id: string }>(secret, "create_recipe", recipeBody());
  return toolData<ShoppingList>(secret, "add_recipe_to_shopping_list", { recipeId: id });
}

/** bob joins alice's household, through the REST API so this file does not depend on the household tools */
async function joinHousehold(alice: TestUser, bob: TestUser) {
  expect((await request(mcp.app, "/api/v1/household", { body: { name: "Home" }, cookie: alice.cookie })).status).toBe(201);
  const { invite } = await jsonOf(await request(mcp.app, "/api/v1/household/invites", { body: { userId: bob.id }, cookie: alice.cookie }));
  expect((await request(mcp.app, `/api/v1/household/invites/${invite.id}/accept`, { body: { confirm: true }, cookie: bob.cookie })).status).toBe(200);
}

describe("shopping list tools", () => {
  it("edits a manual item but not the items of a recipe", async () => {
    const { secret } = await mcp.setup();
    const list = await listWithRecipe(secret);
    const updated = await toolData<ShoppingList>(secret, "update_shopping_item", { id: list.manual[0].id, name: "Oat milk", amount: null });
    expect(updated.manual[0]).toMatchObject({ name: "Oat milk", amount: null, unit: "l" });

    expect(await toolError(secret, "update_shopping_item", { id: list.recipes[0].items[0].id, name: "Rye" })).toContain("Only items you added yourself");
    expect(await toolError(secret, "update_shopping_item", { id: list.manual[0].id })).toContain("at least one field");
    expect(await toolError(secret, "update_shopping_item", { id: "missing", name: "x" })).toContain("not found");
  });

  it("deletes an item and restores it", async () => {
    const { secret } = await mcp.setup();
    const list = await listWithRecipe(secret);
    const removal = await toolData<ShoppingRemoval>(secret, "delete_shopping_item", { id: list.recipes[0].items[0].id });
    // The recipe had only this item, so it goes too
    expect(removal.list.recipes).toEqual([]);
    expect(removal.removed.recipes).toHaveLength(1);

    const restored = await toolData<ShoppingList>(secret, "restore_shopping_list", { removed: removal.removed });
    expect(allItems(restored).map((item) => item.id)).toEqual(allItems(list).map((item) => item.id));
    const again = await toolData<ShoppingList>(secret, "restore_shopping_list", { removed: removal.removed });
    expect(allItems(again)).toHaveLength(2);
  });

  it("scales and removes a recipe on the list", async () => {
    const { secret } = await mcp.setup();
    const groupId = (await listWithRecipe(secret)).recipes[0].id;
    const scaled = await toolData<ShoppingList>(secret, "update_shopping_list_recipe", { id: groupId, amountMultiplier: 3 });
    expect(scaled.recipes[0].amountMultiplier).toBe(3);
    expect(await toolError(secret, "update_shopping_list_recipe", { id: groupId, amountMultiplier: 0 })).toBeTruthy();

    const removal = await toolData<ShoppingRemoval>(secret, "remove_recipe_from_shopping_list", { id: groupId });
    expect(removal.list.recipes).toEqual([]);
    expect(removal.list.manual).toHaveLength(1);
    expect(await toolError(secret, "remove_recipe_from_shopping_list", { id: groupId })).toContain("not found");
  });

  it("clears the checked items, then the whole list", async () => {
    const { secret } = await mcp.setup();
    const list = await listWithRecipe(secret);
    await toolData(secret, "set_shopping_items_checked", { ids: [list.manual[0].id], checked: true });
    const checked = await toolData<ShoppingRemoval>(secret, "clear_checked_items");
    expect(checked.removed.items.map((item) => item.name)).toEqual(["Milk"]);
    expect(allItems(checked.list).map((item) => item.name)).toEqual(["Flour"]);

    const cleared = await toolData<ShoppingRemoval>(secret, "clear_shopping_list");
    expect(cleared.list.recipes).toEqual([]);
    expect(cleared.removed.recipes).toHaveLength(1);
  });

  it("refuses every write to a read-only key", async () => {
    const { alice, secret } = await mcp.setup();
    const list = await listWithRecipe(secret);
    const reader = await mcp.createKey(alice, ["shopping_list:read"]);
    const itemId = list.manual[0].id;
    const groupId = list.recipes[0].id;
    for (const [name, args] of [
      ["update_shopping_item", { id: itemId, name: "x" }],
      ["delete_shopping_item", { id: itemId }],
      ["update_shopping_list_recipe", { id: groupId, amountMultiplier: 2 }],
      ["remove_recipe_from_shopping_list", { id: groupId }],
      ["clear_checked_items", {}],
      ["clear_shopping_list", {}],
      ["restore_shopping_list", { removed: { recipes: [], items: [] } }],
    ] as const) {
      expect(await toolError(reader, name, args)).toContain("needs the shopping_list:write scope");
    }
    expect(allItems(await toolData<ShoppingList>(reader, "get_shopping_list"))).toHaveLength(2);
  });

  it("works on the household list and never on someone else's", async () => {
    const { alice, secret } = await mcp.setup();
    const bob = await createTestUser(mcp.test.ctx);
    const carol = await createTestUser(mcp.test.ctx);
    await joinHousehold(alice, bob);
    const list = await listWithRecipe(secret);

    const carolKey = await mcp.createKey(carol);
    expect(await toolError(carolKey, "delete_shopping_item", { id: list.manual[0].id })).toContain("not found");
    expect(await toolError(carolKey, "remove_recipe_from_shopping_list", { id: list.recipes[0].id })).toContain("not found");

    const bobKey = await mcp.createKey(bob);
    await toolData(bobKey, "update_shopping_item", { id: list.manual[0].id, amount: 2 });
    await toolData(bobKey, "clear_shopping_list");
    expect(allItems(await toolData<ShoppingList>(secret, "get_shopping_list"))).toEqual([]);
  });
});
