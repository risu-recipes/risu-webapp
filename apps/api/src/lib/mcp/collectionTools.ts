import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { collectionListQuerySchema, collectionOrderSchema, createCollectionSchema, publicCollectionsQuerySchema, updateCollectionSchema } from "@risu/shared/collection";
import { discoverQuerySchema, discoverSortOf, maxRecipePageSize, ratingInputSchema } from "@risu/shared/recipe";
import { createReportSchema } from "@risu/shared/report";
import { profileQuerySchema } from "@risu/shared/user";
import { z } from "zod";
import { addRecipe, createCollection, deleteCollection, getCollection, listCollections, listPublicCollections, removeRecipe, reorderRecipes, updateCollection } from "../collections/collections";
import { saveCollection, unsaveCollection } from "../collections/savedCollections";
import { rateRecipe, unrateRecipe } from "../recipes/ratings";
import { getRecipe, listRecipes } from "../recipes/recipes";
import { listSaved, requestPublic, saveRecipe, unsaveRecipe } from "../recipes/saved";
import { createReport } from "../reports/reports";
import { getUserProfile, getUserProfileByUsername } from "../users/profile";
import { defineTool, toolResult } from "./defineTool";
import { recipeId } from "./recipeTools";

const collectionId = z.string().min(1).max(64).describe("The id of the collection, as returned by list_collections or list_public_collections");
const pageSize = z.number().int().min(1).max(maxRecipePageSize).default(25);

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
const discoverInput = discoverQuerySchema.pick({ sort: true, page: true, language: true }).extend({
  q: z.string().trim().min(1).max(100).optional().describe("Search text: matches title, description and ingredients; the last word also matches as a prefix"),
  pageSize,
  category: z.string().min(1).optional().describe("Only recipes in this category; ids come from list_categories"),
  label: z.string().min(1).optional().describe("Only recipes you put this label on; ids come from list_labels"),
});
const profileInput = profileQuerySchema
  .pick({ sort: true, page: true })
  .extend({
    userId: z.string().min(1).max(64).optional().describe("The id of the user, for example a recipe's owner.id"),
    username: z.string().min(1).max(100).optional().describe("Or the username, for example a recipe's owner.username (any case)"),
    pageSize,
  })
  .refine((input) => (input.userId === undefined) !== (input.username === undefined), "Send either userId or username");
const rateInput = z.object({ id: recipeId, stars: ratingInputSchema.shape.stars.describe("1 to 5 stars") });
const reportInput = createReportSchema.extend({
  targetType: createReportSchema.shape.targetType.describe("What is reported: a recipe, a collection or a user"),
  targetId: createReportSchema.shape.targetId.describe("The id of the recipe, collection or user"),
  reason: createReportSchema.shape.reason.describe("Why it is reported"),
  note: createReportSchema.shape.note.describe("Optional details for the admins"),
});

/** Collections, saved recipes, ratings, Discover and public profiles */
export function registerCollectionTools(server: McpServer, caller: McpCaller): void {
  registerSavedTools(server, caller);
  registerCollectionCrudTools(server, caller);
  registerCommunityTools(server, caller);
}

function registerSavedTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "list_saved_recipes",
    {
      title: "List saved recipes",
      description: "Lists the public recipes of others that you saved, newest first. available false means the recipe is gone or no longer public, and deletedAt is set when its owner deleted it; requestedAt is when you last asked its owner to make it public again.",
      scope: "recipes:read",
      input: z.object({}),
      readOnly: true,
    },
    () => {
      const items = listSaved(ctx, user.id);
      return toolResult(`${items.length} saved recipes`, { items });
    }
  );

  defineTool(
    server,
    caller,
    "save_recipe",
    { title: "Save a recipe", description: "Saves someone else's public recipe to your library. Returns the recipe.", scope: "recipes:write", input: z.object({ id: recipeId }), readOnly: false },
    ({ id }) => {
      saveRecipe(ctx, user, id);
      const recipe = getRecipe(ctx, user, id);
      return toolResult(`Saved recipe "${recipe.title}"`, { ...recipe });
    }
  );

  defineTool(
    server,
    caller,
    "unsave_recipe",
    {
      title: "Remove a saved recipe",
      description: "Removes a recipe from your saved recipes, together with the labels you put on it.",
      scope: "recipes:write",
      input: z.object({ id: recipeId }),
      readOnly: false,
      destructive: true,
    },
    ({ id }) => {
      unsaveRecipe(ctx, user, id);
      return toolResult(`Removed recipe ${id} from your saved recipes`, { id, saved: false });
    }
  );

  defineTool(
    server,
    caller,
    "request_public_recipe",
    {
      title: "Ask to make a saved recipe public again",
      description: "Asks the owner of a saved recipe that is no longer public (available false and deletedAt null in list_saved_recipes) to make it public again; a deleted recipe cannot be asked back. The owner gets a notification. Once a week per recipe.",
      scope: "recipes:write",
      input: z.object({ id: recipeId }),
      readOnly: false,
    },
    ({ id }) => {
      const request = requestPublic(ctx, user, id);
      return toolResult(`Asked the owner at ${request.requestedAt}`, { ...request });
    }
  );

  defineTool(
    server,
    caller,
    "rate_recipe",
    { title: "Rate a recipe", description: "Gives a recipe 1 to 5 stars, replacing your earlier rating. Returns the recipe.", scope: "recipes:write", input: rateInput, readOnly: false },
    ({ id, stars }) => {
      rateRecipe(ctx, user, id, stars);
      const recipe = getRecipe(ctx, user, id);
      return toolResult(`Rated "${recipe.title}" with ${stars} stars`, { ...recipe });
    }
  );

  defineTool(
    server,
    caller,
    "remove_rating",
    { title: "Remove your rating", description: "Removes your rating of a recipe. Returns the recipe.", scope: "recipes:write", input: z.object({ id: recipeId }), readOnly: false, destructive: true },
    ({ id }) => {
      unrateRecipe(ctx, user, id);
      const recipe = getRecipe(ctx, user, id);
      return toolResult(`Removed your rating of "${recipe.title}"`, { ...recipe });
    }
  );
}

function registerCollectionCrudTools(server: McpServer, caller: McpCaller): void {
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

function registerCommunityTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "discover",
    {
      title: "Discover public recipes",
      description: "Lists the public recipes of everyone else on this instance (your own are in list_recipes), as the Discover screen does: the best rated first, or the best match first with a search text, unless you choose a sort. Filter by search text, language, category or label. Public collections come from list_public_collections.",
      scope: "recipes:read",
      input: discoverInput,
      readOnly: true,
    },
    (input) => {
      const query = discoverQuerySchema.parse(input);
      const page = listRecipes(ctx, user, { ...query, sort: discoverSortOf(query), scope: "public" }, { othersOnly: true });
      return toolResult(`${page.total} public recipes, page ${page.page}`, { ...page });
    }
  );

  defineTool(
    server,
    caller,
    "get_user_profile",
    {
      title: "Get a user's public profile",
      description: "Returns what a user chose to make public: username, name, bio, avatar and their public recipes. Look the user up by id or by username.",
      scope: "recipes:read",
      input: profileInput,
      readOnly: true,
    },
    ({ userId, username, ...query }) => {
      const parsed = profileQuerySchema.parse(query);
      const profile = username === undefined ? getUserProfile(ctx, user, userId ?? "", parsed) : getUserProfileByUsername(ctx, user, username, parsed);
      return toolResult(`Profile of ${profile.displayName} with ${profile.publicRecipeCount} public recipes`, { ...profile });
    }
  );

  defineTool(
    server,
    caller,
    "report_content",
    {
      title: "Report content to the admins",
      description: "Reports a public recipe, a public collection or a user to the admins of this instance, for spam, offensive content or copyright. The owner does not learn who reported. Only use it when the user asks to.",
      scope: "recipes:write",
      input: reportInput,
      readOnly: false,
    },
    (input) => {
      const report = createReport(ctx, user, input);
      return toolResult(`Reported the ${input.targetType} to the admins`, { ...report });
    }
  );
}
