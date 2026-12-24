import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { collectionListQuerySchema, collectionOrderSchema, createCollectionSchema, publicCollectionsQuerySchema, updateCollectionSchema } from "@risu/shared/collection";
import { z } from "zod";
import { addRecipe, createCollection, deleteCollection, getCollection, listCollections, listPublicCollections, removeRecipe, reorderRecipes, updateCollection } from "../collections/collections";
import { saveCollection, unsaveCollection } from "../collections/savedCollections";
import { defineTool, idInput, toolResult } from "./defineTool";
import { recipeId } from "./recipeTools";

const collectionId = idInput("The id of the collection, as returned by list_collections or list_public_collections");

const createInput = createCollectionSchema.extend({
  name: createCollectionSchema.shape.name.describe("The name of the collection"),
  description: createCollectionSchema.shape.description.describe("A short text about the collection"),
  visibility: createCollectionSchema.shape.visibility.describe("private: only you see it. household: you and the members of your household. public: everyone on this instance can see it"),
});
// Every field optional like the PATCH body; its "at least one field" rule runs when the tool parses the changes
const updateInput = z.object({
  id: collectionId,
  name: updateCollectionSchema.shape.name.describe("A new name"),
  description: updateCollectionSchema.shape.description.describe("A new description"),
  visibility: updateCollectionSchema.shape.visibility.describe("private, household or public"),
});
const collectionRecipeInput = z.object({ id: collectionId, recipeId });
const orderInput = z.object({ id: collectionId, recipeIds: collectionOrderSchema.shape.recipeIds.describe("Every recipe id of the collection exactly once, in the new order, unavailable ones included") });
const listInput = z.object({ source: collectionListQuerySchema.shape.source.describe("own: only yours. saved: only the ones of others you saved. household: the ones other members of your household share with it. All three if left out") });
const publicInput = publicCollectionsQuerySchema.pick({ page: true }).extend({
  q: publicCollectionsQuerySchema.shape.q.describe("Search text: only collections whose name contains it (any case)"),
  ownerId: publicCollectionsQuerySchema.shape.ownerId.describe("Only the public collections of this user"),
  pageSize: z.number().int().min(1).max(100).default(24),
});

export function registerCollectionTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "list_collections",
    {
      title: "List your collections",
      description: "Lists your own collections, the ones your household shares with you and the ones of others you saved, last changed first. Saved ones that are gone or private come last with available false.",
      scope: "recipes:read",
      input: listInput,
      readOnly: true,
    },
    ({ source }) => {
      const items = listCollections(ctx, user, source);
      return toolResult(`${items.length} collections`, { items });
    }
  );

  defineTool(
    server,
    caller,
    "list_public_collections",
    { title: "List public collections", description: "Lists the public collections of everyone on this instance, or of one user. Use q to search by name.", scope: "recipes:read", input: publicInput, readOnly: true },
    (query) => {
      const page = listPublicCollections(ctx, user, publicCollectionsQuerySchema.parse(query));
      return toolResult(`${page.total} public collections, page ${page.page}`, { ...page });
    }
  );

  defineTool(
    server,
    caller,
    "get_collection",
    {
      title: "Get a collection",
      description: "Returns a collection you can open (yours or a public one) with its recipes in order. For your own, unavailableRecipeIds lists entries you cannot open anymore.",
      scope: "recipes:read",
      input: z.object({ id: collectionId }),
      readOnly: true,
    },
    ({ id }) => {
      const collection = getCollection(ctx, user, id);
      return toolResult(`Collection "${collection.name}" with ${collection.recipes.length} recipes`, { ...collection });
    }
  );

  defineTool(
    server,
    caller,
    "create_collection",
    { title: "Create a collection", description: "Creates a collection owned by you, private unless visibility says otherwise. Returns it with its id.", scope: "recipes:write", input: createInput, readOnly: false },
    (input) => {
      const collection = createCollection(ctx, user, input);
      return toolResult(`Created collection "${collection.name}" with id ${collection.id}`, { ...collection });
    }
  );

  defineTool(
    server,
    caller,
    "update_collection",
    { title: "Update a collection", description: "Changes the name, description or visibility of one of your collections. Send only what changes.", scope: "recipes:write", input: updateInput, readOnly: false },
    ({ id, ...changes }) => {
      const collection = updateCollection(ctx, user, id, updateCollectionSchema.parse(changes));
      return toolResult(`Updated collection "${collection.name}"`, { ...collection });
    }
  );

  defineTool(
    server,
    caller,
    "delete_collection",
    {
      title: "Delete a collection",
      description: "Deletes one of your collections for good. The recipes in it stay.",
      scope: "recipes:write",
      input: z.object({ id: collectionId }),
      readOnly: false,
      destructive: true,
    },
    async ({ id }) => {
      await deleteCollection(ctx, user, id);
      return toolResult(`Deleted collection ${id}`, { id, deleted: true });
    }
  );

  defineTool(
    server,
    caller,
    "add_recipe_to_collection",
    {
      title: "Add a recipe to a collection",
      description: "Adds a recipe you can read to the end of one of your collections; adding it twice changes nothing. Returns the collection.",
      scope: "recipes:write",
      input: collectionRecipeInput,
      readOnly: false,
    },
    ({ id, recipeId: recipe }) => {
      const collection = addRecipe(ctx, user, id, recipe);
      return toolResult(`Collection "${collection.name}" now has ${collection.recipes.length} recipes`, { ...collection });
    }
  );

  defineTool(
    server,
    caller,
    "remove_recipe_from_collection",
    {
      title: "Remove a recipe from a collection",
      description: "Removes a recipe from one of your collections. The recipe itself stays.",
      scope: "recipes:write",
      input: collectionRecipeInput,
      readOnly: false,
      destructive: true,
    },
    ({ id, recipeId: recipe }) => {
      removeRecipe(ctx, user, id, recipe);
      return toolResult(`Removed recipe ${recipe} from collection ${id}`, { id, recipeId: recipe, removed: true });
    }
  );

  defineTool(
    server,
    caller,
    "reorder_collection",
    {
      title: "Reorder a collection",
      description: "Puts the recipes of one of your collections in a new order. Call get_collection first and send every recipe id once, including unavailableRecipeIds.",
      scope: "recipes:write",
      input: orderInput,
      readOnly: false,
      destructive: true,
    },
    ({ id, recipeIds }) => {
      const collection = reorderRecipes(ctx, user, id, recipeIds);
      return toolResult(`Reordered collection "${collection.name}"`, { ...collection });
    }
  );

  defineTool(
    server,
    caller,
    "save_collection",
    { title: "Save a collection", description: "Saves someone else's public collection to your collections. Returns it.", scope: "recipes:write", input: z.object({ id: collectionId }), readOnly: false },
    ({ id }) => {
      saveCollection(ctx, user, id);
      const collection = getCollection(ctx, user, id);
      return toolResult(`Saved collection "${collection.name}"`, { ...collection });
    }
  );

  defineTool(
    server,
    caller,
    "unsave_collection",
    { title: "Remove a saved collection", description: "Removes a collection of someone else from your saved collections.", scope: "recipes:write", input: z.object({ id: collectionId }), readOnly: false, destructive: true },
    ({ id }) => {
      unsaveCollection(ctx, user, id);
      return toolResult(`Removed collection ${id} from your saved collections`, { id, saved: false });
    }
  );
}
