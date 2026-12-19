import type { Collection, CollectionListItem } from "@risu/shared/collection";
import type { Recipe, SavedRecipe } from "@risu/shared/recipe";
import { describe, expect, it } from "bun:test";
import { recipeBody, useMcpTestApp } from "../../test/mcpHelpers";

const mcp = useMcpTestApp();

/** alice with a full key, and the admin as another user with a key of their own */
async function twoUsers() {
  const { admin, alice, secret } = await mcp.setup();
  return { admin, alice, secret, other: await mcp.createKey(admin) };
}

const createRecipe = (secret: string, overrides: Record<string, unknown> = {}) =>
  mcp.toolData<{ recipe: Recipe }>(secret, "create_recipe", recipeBody(overrides)).then((data) => data.recipe);
const createCollection = (secret: string, args: Record<string, unknown> = {}) => mcp.toolData<Collection>(secret, "create_collection", { name: "Dinner", ...args });

describe("saved recipes", () => {
  it("saves, lists and unsaves someone else's public recipe", async () => {
    const { secret, other } = await twoUsers();
    const recipe = await createRecipe(other, { title: "Soup", visibility: "public" });
    expect((await mcp.toolData<Recipe>(secret, "save_recipe", { id: recipe.id })).saved).toBe(true);
    const { items } = await mcp.toolData<{ items: SavedRecipe[] }>(secret, "list_saved_recipes");
    expect(items.map((item) => [item.recipeId, item.title, item.available])).toEqual([[recipe.id, "Soup", true]]);

    expect(await mcp.toolData(secret, "unsave_recipe", { id: recipe.id })).toEqual({ id: recipe.id, saved: false });
    expect((await mcp.toolData(secret, "list_saved_recipes")).items).toEqual([]);
  });

  it("refuses private recipes of others and your own", async () => {
    const { secret, other } = await twoUsers();
    const hidden = await createRecipe(other);
    const own = await createRecipe(secret, { visibility: "public" });
    expect(await mcp.toolError(secret, "save_recipe", { id: hidden.id })).toBe("Recipe not found");
    expect(await mcp.toolError(secret, "save_recipe", { id: own.id })).toBe("You cannot save your own recipe");
  });

  it("asks the owner to make a saved recipe public again, once a week", async () => {
    const { secret, other } = await twoUsers();
    const recipe = await createRecipe(other, { visibility: "public" });
    await mcp.toolData(secret, "save_recipe", { id: recipe.id });
    expect(await mcp.toolError(secret, "request_public_recipe", { id: recipe.id })).toBe("This recipe is still available");

    await mcp.toolData(other, "update_recipe", { id: recipe.id, changes: { visibility: "private" } });
    const { requestedAt } = await mcp.toolData<{ requestedAt: string }>(secret, "request_public_recipe", { id: recipe.id });
    expect((await mcp.toolData(secret, "list_saved_recipes")).items[0]).toMatchObject({ available: false, requestedAt });
    expect(await mcp.toolError(secret, "request_public_recipe", { id: recipe.id })).toMatch(/^You can ask once a week per recipe \(retry after \d+ seconds\)$/);
  });

  it("refuses a request for a recipe you never saved", async () => {
    const { secret, other } = await twoUsers();
    const hidden = await createRecipe(other);
    expect(await mcp.toolError(secret, "request_public_recipe", { id: hidden.id })).toBe("Saved recipe not found");
  });
});

describe("ratings", () => {
  it("rates a public recipe and removes the rating", async () => {
    const { secret, other } = await twoUsers();
    const recipe = await createRecipe(other, { visibility: "public" });
    expect((await mcp.toolData<Recipe>(secret, "rate_recipe", { id: recipe.id, stars: 4 })).community).toEqual({ average: 4, count: 1, mine: 4 });
    expect((await mcp.toolData<Recipe>(secret, "remove_rating", { id: recipe.id })).community).toEqual({ average: null, count: 0, mine: null });
  });

  it("refuses your own recipe, private ones of others and stars out of range", async () => {
    const { secret, other } = await twoUsers();
    const own = await createRecipe(secret, { visibility: "public" });
    const hidden = await createRecipe(other);
    expect(await mcp.toolError(secret, "rate_recipe", { id: own.id, stars: 5 })).toBe("You cannot rate your own recipe");
    expect(await mcp.toolError(secret, "rate_recipe", { id: hidden.id, stars: 5 })).toBe("Recipe not found");
    expect(await mcp.toolError(secret, "remove_rating", { id: hidden.id })).toBe("Recipe not found");
    expect((await mcp.callTool(secret, "rate_recipe", { id: own.id, stars: 6 })).isError).toBe(true);
  });
});

describe("collections", () => {
  it("creates, reads, updates, lists and deletes your collection", async () => {
    const { secret } = await mcp.setup();
    const created = await createCollection(secret, { description: "Weeknights" });
    expect(created).toMatchObject({ name: "Dinner", description: "Weeknights", visibility: "private" });
    expect((await mcp.toolData<Collection>(secret, "get_collection", { id: created.id })).recipes).toEqual([]);

    const updated = await mcp.toolData<Collection>(secret, "update_collection", { id: created.id, name: "Suppers", visibility: "public" });
    expect(updated).toMatchObject({ name: "Suppers", description: "Weeknights", visibility: "public" });
    expect(await mcp.toolError(secret, "update_collection", { id: created.id })).toContain("Send at least one field");

    const { items } = await mcp.toolData<{ items: CollectionListItem[] }>(secret, "list_collections", { source: "own" });
    expect(items.map((item) => item.name)).toEqual(["Suppers"]);

    expect(await mcp.toolData(secret, "delete_collection", { id: created.id })).toEqual({ id: created.id, deleted: true });
    expect(await mcp.toolError(secret, "get_collection", { id: created.id })).toBe("Collection not found");
  });

  it("adds, reorders and removes recipes", async () => {
    const { secret } = await mcp.setup();
    const bread = await createRecipe(secret, { title: "Bread" });
    const soup = await createRecipe(secret, { title: "Soup" });
    const collection = await createCollection(secret);
    await mcp.toolData(secret, "add_recipe_to_collection", { id: collection.id, recipeId: bread.id });
    const added = await mcp.toolData<Collection>(secret, "add_recipe_to_collection", { id: collection.id, recipeId: soup.id });
    expect(added.recipes.map((recipe) => recipe.title)).toEqual(["Bread", "Soup"]);

    const reordered = await mcp.toolData<Collection>(secret, "reorder_collection", { id: collection.id, recipeIds: [soup.id, bread.id] });
    expect(reordered.recipes.map((recipe) => recipe.title)).toEqual(["Soup", "Bread"]);
    expect(await mcp.toolError(secret, "reorder_collection", { id: collection.id, recipeIds: [soup.id] })).toBe("Send every recipe of the collection exactly once");

    await mcp.toolData(secret, "remove_recipe_from_collection", { id: collection.id, recipeId: soup.id });
    expect((await mcp.toolData<Collection>(secret, "get_collection", { id: collection.id })).recipes.map((recipe) => recipe.title)).toEqual(["Bread"]);
  });

  it("keeps others out of a private collection and lets only the owner change a public one", async () => {
    const { secret, other } = await twoUsers();
    const hidden = await createCollection(other);
    const shown = await createCollection(other, { visibility: "public" });
    const recipe = await createRecipe(secret);
    expect(await mcp.toolError(secret, "get_collection", { id: hidden.id })).toBe("Collection not found");
    expect(await mcp.toolError(secret, "update_collection", { id: hidden.id, name: "Mine" })).toBe("Collection not found");
    expect(await mcp.toolError(secret, "delete_collection", { id: shown.id })).toBe("Only the owner can change this collection");
    expect(await mcp.toolError(secret, "add_recipe_to_collection", { id: shown.id, recipeId: recipe.id })).toBe("Only the owner can change this collection");
    expect(await mcp.toolError(secret, "remove_recipe_from_collection", { id: shown.id, recipeId: recipe.id })).toBe("Only the owner can change this collection");
    expect(await mcp.toolError(secret, "reorder_collection", { id: shown.id, recipeIds: [] })).toBe("Only the owner can change this collection");
  });

  it("refuses to add a recipe you cannot read", async () => {
    const { secret, other } = await twoUsers();
    const hidden = await createRecipe(other);
    const collection = await createCollection(secret);
    expect(await mcp.toolError(secret, "add_recipe_to_collection", { id: collection.id, recipeId: hidden.id })).toBe("Recipe not found");
  });

  it("lists public collections and saves and unsaves one of someone else", async () => {
    const { admin, secret, other } = await twoUsers();
    const shown = await createCollection(other, { name: "Cakes", visibility: "public" });
    const cake = await createRecipe(other, { title: "Cake", visibility: "public" });
    await mcp.toolData(other, "add_recipe_to_collection", { id: shown.id, recipeId: cake.id });
    await createCollection(other, { name: "Secret" });
    const page = await mcp.toolData<{ items: Collection[]; total: number }>(secret, "list_public_collections", { ownerId: admin.id });
    expect(page.items.map((item) => item.name)).toEqual(["Cakes"]);
    const found = await mcp.toolData<{ items: Collection[]; total: number }>(secret, "list_public_collections", { q: "  CAK " });
    expect(found.items.map((item) => item.name)).toEqual(["Cakes"]);
    expect((await mcp.toolData<{ total: number }>(secret, "list_public_collections", { q: "soup" })).total).toBe(0);
    expect((await mcp.toolData<{ total: number }>(secret, "list_public_collections", { q: "%" })).total).toBe(0);

    expect((await mcp.toolData<Collection>(secret, "save_collection", { id: shown.id })).saved).toBe(true);
    expect((await mcp.toolData(secret, "list_collections", { source: "saved" })).items.map((item: Collection) => item.id)).toEqual([shown.id]);
    expect(await mcp.toolData(secret, "unsave_collection", { id: shown.id })).toEqual({ id: shown.id, saved: false });
    expect((await mcp.toolData(secret, "list_collections", { source: "saved" })).items).toEqual([]);
  });

  it("refuses to save your own or a private collection", async () => {
    const { secret, other } = await twoUsers();
    const own = await createCollection(secret, { visibility: "public" });
    const hidden = await createCollection(other);
    expect(await mcp.toolError(secret, "save_collection", { id: own.id })).toBe("You cannot save your own collection");
    expect(await mcp.toolError(secret, "save_collection", { id: hidden.id })).toBe("Collection not found");
  });
});

describe("discover and profiles", () => {
  it("discovers public recipes of everyone else, not private or own ones", async () => {
    const { secret, other } = await twoUsers();
    await createRecipe(other, { title: "Soup", visibility: "public" });
    await createRecipe(other, { title: "Secret" });
    await createRecipe(secret, { title: "My soup", visibility: "public" });
    const page = await mcp.toolData<{ items: Recipe[]; total: number }>(secret, "discover", { q: "soup" });
    expect(page.items.map((recipe) => recipe.title)).toEqual(["Soup"]);
    expect((await mcp.toolData(secret, "discover")).total).toBe(1);
  });

  it("shows a user's public profile with only their public recipes", async () => {
    const { admin, secret, other } = await twoUsers();
    await createRecipe(other, { title: "Soup", visibility: "public" });
    await createRecipe(other, { title: "Secret" });
    const profile = await mcp.toolData(secret, "get_user_profile", { userId: admin.id });
    expect(profile.id).toBe(admin.id);
    expect(profile.publicRecipeCount).toBe(1);
    expect(profile.recipes.items.map((recipe: Recipe) => recipe.title)).toEqual(["Soup"]);
    expect(await mcp.toolError(secret, "get_user_profile", { userId: "nobody" })).toBe("User not found");
    const byName = await mcp.toolData(secret, "get_user_profile", { username: profile.username.toUpperCase() });
    expect(byName).toMatchObject({ id: admin.id, username: profile.username });
    expect(await mcp.toolError(secret, "get_user_profile", { username: "nobody-here" })).toBe("User not found");
    expect(await mcp.toolError(secret, "get_user_profile", {})).toContain("either userId or username");
  });
});

describe("report_content", () => {
  it("reports a public recipe once", async () => {
    const { secret, other } = await twoUsers();
    const recipe = await createRecipe(other, { visibility: "public" });
    const report = await mcp.toolData<{ id: string }>(secret, "report_content", { targetType: "recipe", targetId: recipe.id, reason: "spam", note: "Ads" });
    expect(report.id).toBeTruthy();
    expect(await mcp.toolError(secret, "report_content", { targetType: "recipe", targetId: recipe.id, reason: "spam" })).toBe("You already reported this");
  });

  it("refuses content you cannot see or own", async () => {
    const { secret, other } = await twoUsers();
    const hidden = await createRecipe(other);
    const ownCollection = await createCollection(secret, { visibility: "public" });
    expect(await mcp.toolError(secret, "report_content", { targetType: "recipe", targetId: hidden.id, reason: "spam" })).toBe("Recipe not found");
    expect(await mcp.toolError(secret, "report_content", { targetType: "collection", targetId: ownCollection.id, reason: "spam" })).toBe("You cannot report your own collection");
  });
});

describe("scopes", () => {
  it("lets a read-only key read but not write", async () => {
    const { alice, secret, other } = await twoUsers();
    const recipe = await createRecipe(other, { visibility: "public" });
    const collection = await createCollection(secret);
    const readOnly = await mcp.createKey(alice, ["recipes:read"]);

    expect((await mcp.toolData(readOnly, "list_collections")).items).toHaveLength(1);
    expect((await mcp.toolData(readOnly, "discover")).total).toBe(1);

    const writes: [string, Record<string, unknown>][] = [
      ["save_recipe", { id: recipe.id }],
      ["unsave_recipe", { id: recipe.id }],
      ["request_public_recipe", { id: recipe.id }],
      ["rate_recipe", { id: recipe.id, stars: 3 }],
      ["remove_rating", { id: recipe.id }],
      ["create_collection", { name: "New" }],
      ["update_collection", { id: collection.id, name: "New" }],
      ["delete_collection", { id: collection.id }],
      ["add_recipe_to_collection", { id: collection.id, recipeId: recipe.id }],
      ["remove_recipe_from_collection", { id: collection.id, recipeId: recipe.id }],
      ["reorder_collection", { id: collection.id, recipeIds: [] }],
      ["save_collection", { id: collection.id }],
      ["unsave_collection", { id: collection.id }],
      ["report_content", { targetType: "recipe", targetId: recipe.id, reason: "spam" }],
    ];
    for (const [name, args] of writes) {
      expect(await mcp.toolError(readOnly, name, args)).toContain("needs the recipes:write scope");
    }
    expect((await mcp.toolData(secret, "get_collection", { id: collection.id })).name).toBe("Dinner");
  });

  it("needs recipes:read for the reads", async () => {
    const { alice } = await mcp.setup();
    const shoppingOnly = await mcp.createKey(alice, ["shopping_list:read"]);
    for (const name of ["list_saved_recipes", "list_collections", "discover"]) {
      expect(await mcp.toolError(shoppingOnly, name)).toContain("needs the recipes:read scope");
    }
  });
});
