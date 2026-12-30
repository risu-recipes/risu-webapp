import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { maxSimilarMatches, maxSimilarPicks, similarQuerySchema } from "@risu/shared/cook";
import { recipeLabelsSchema } from "@risu/shared/label";
import { cookedInputSchema, cookingHistoryQuerySchema, cookingScopes, importUrlInputSchema, maxRecipePageSize, recipeBaseSchema, recipeInputSchema, recipeListQuerySchema } from "@risu/shared/recipe";
import { z } from "zod";
import { listCategories } from "../categories/categories";
import { collectionsForRecipe } from "../collections/collections";
import { similarRecipes } from "../cook/similarRecipes";
import { limitAction } from "../http/rateLimit";
import { rateLimits } from "../http/rateLimits";
import { createRecipeImporter } from "../imports/fromLink/createRecipeImporter";
import { listLabels } from "../labels/labels";
import { deleteCooked, listCooked, logCooked } from "../recipes/cooked";
import { listCookingHistory } from "../recipes/cookingHistory";
import { copyRecipe } from "../recipes/copy";
import { listLibrary } from "../recipes/library";
import { listRecipes } from "../recipes/recipeList";
import { applyRecipePatch, recipePatchSchema } from "../recipes/recipePatch";
import { createRecipe, deleteRecipe, setRecipeLabels, updateRecipe } from "../recipes/recipes";
import { getRecipe } from "../recipes/recipeView";
import { defineTool, idInput, toolResult } from "./defineTool";

export const recipeId = idInput("The id of the recipe, as returned by list_recipes");

const listInput = recipeListQuerySchema.pick({ scope: true, sort: true, page: true, category: true, label: true, language: true }).extend({
  q: z.string().trim().min(1).max(100).optional().describe("Search text: matches title, description, ingredients and category names; the last word also matches as a prefix"),
  totalTimeUnder: recipeListQuerySchema.shape.totalTimeUnder.describe("Only recipes that take less than this many seconds in total (1800 is half an hour); ones without a time are left out"),
  difficulty: recipeListQuerySchema.shape.difficulty.describe("Only recipes of this level; ones without a difficulty are left out"),
  pageSize: z.number().int().min(1).max(maxRecipePageSize).default(25),
  category: z.string().min(1).optional().describe("Only recipes in this category; ids come from list_categories"),
  label: z.string().min(1).optional().describe("Only recipes you put this label on; ids come from list_labels"),
  scope: recipeListQuerySchema.shape.scope.describe("mine: your recipes. household: shared with your household. public: public recipes of everyone. all: your own plus saved ones"),
});

const updateInput = z.object({
  id: recipeId,
  changes: recipePatchSchema.describe(
    "Only the fields to change, in the format of create_recipe. Fields left out stay as they are. A field that is sent replaces the old value as a whole: a list (ingredientCategories, stepCategories, sources, categoryIds) becomes exactly the list sent, amountsTo the object sent"
  ),
  baseUpdatedAt: recipeBaseSchema.shape.baseUpdatedAt.describe("The updatedAt of the recipe as get_recipe returned it; the update is refused if the recipe changed since"),
});
const cookedInput = z.object({ id: recipeId, cookedAt: cookedInputSchema.shape.cookedAt.describe("When it was cooked, ISO 8601 with offset; now if left out") });
const deleteCookedInput = z.object({ id: recipeId, eventId: idInput("The id of the entry, as returned by list_cooked") });
const cookingHistoryInput = z.object({
  from: z.string().describe("Start of the range, included: ISO 8601 time with offset, such as 2026-12-01T00:00:00+01:00"),
  to: z.string().describe("End of the range, not included: ISO 8601 time with offset"),
  scope: z.enum(cookingScopes).optional().describe("me (default) or household"),
});
const similarInput = z.object({
  recipeIds: z.array(recipeId).min(1).max(maxSimilarPicks).describe("One or more recipes you can read"),
  scope: similarQuerySchema.shape.scope.describe("everyone (default): your library and public recipes. mine: your own, your household's and your saved recipes"),
  limit: z.number().int().min(1).max(maxSimilarMatches).default(10).describe("At most this many recipes"),
});
const labelsInput = z.object({
  id: recipeId,
  labelIds: recipeLabelsSchema.shape.labelIds.describe("Every label you want on the recipe afterwards (ids from list_labels); an empty list removes all of yours"),
});

export function registerRecipeTools(server: McpServer, caller: McpCaller): void {
  registerRecipeReads(server, caller);
  registerRecipeChanges(server, caller);
  registerCookingHistoryTools(server, caller);
}

function registerRecipeReads(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "list_recipes",
    {
      title: "List recipes",
      description: "Lists recipes (without ingredients and steps; use get_recipe for those), by default your own, newest first. Filter by search text, language, category, label, total time or difficulty.",
      scope: "recipes:read",
      input: listInput,
      readOnly: true,
    },
    (query) => {
      const parsed = recipeListQuerySchema.parse(query);
      const page = parsed.scope === "all" ? listLibrary(ctx, user, parsed) : listRecipes(ctx, user, parsed);
      return toolResult(`${page.total} recipes, page ${page.page}`, { ...page });
    }
  );

  defineTool(
    server,
    caller,
    "get_recipe",
    { title: "Get a recipe", description: "Returns one recipe with all ingredients, steps and notes.", scope: "recipes:read", input: z.object({ id: recipeId }), readOnly: true },
    ({ id }) => {
      const recipe = getRecipe(ctx, user, id);
      return toolResult(`Recipe "${recipe.title}"`, { ...recipe });
    }
  );

  defineTool(
    server,
    caller,
    "find_similar_recipes",
    {
      title: "Find similar recipes",
      description:
        "Lists the recipes most like the given ones, best first: by the ingredients they share (rare ones say more than onions; salt, oil and other basics do not count), a shared category and a similar total time. " +
        "shares names up to 4 shared foods by id (as in ingredientFoods of get_recipe); it is empty when only the category and the time match. The given recipes are not listed, and ids you cannot read are left out of picked.",
      scope: "recipes:read",
      input: similarInput,
      readOnly: true,
    },
    ({ recipeIds, scope, limit }) => {
      const similar = similarRecipes(ctx, user, { recipes: recipeIds.join(","), scope, limit });
      return toolResult(`${similar.matches.length} similar recipes`, { ...similar });
    }
  );

  defineTool(
    server,
    caller,
    "list_categories",
    { title: "List categories", description: "Lists the recipe categories of this instance (ids for the category filter and the categoryIds of a recipe). mealShare is the whole percent of a person's day one meal of the category is, set by the admins (null: not a meal; a recipe in no category with a share counts as a main meal, 35%).", scope: "recipes:read", input: z.object({}), readOnly: true },
    () => {
      const items = listCategories(ctx.db);
      return toolResult(`${items.length} categories`, { items });
    }
  );

  defineTool(
    server,
    caller,
    "list_labels",
    { title: "List labels", description: "Lists the labels of this instance (ids for the label filter of list_recipes).", scope: "recipes:read", input: z.object({}), readOnly: true },
    () => {
      const items = listLabels(ctx.db);
      return toolResult(`${items.length} labels`, { items });
    }
  );

  defineTool(
    server,
    caller,
    "list_recipe_collections",
    {
      title: "List your collections for a recipe",
      description: "Lists all of your own collections and whether each contains the recipe (contains), for adding or removing it with add_recipe_to_collection and remove_recipe_from_collection.",
      scope: "recipes:read",
      input: z.object({ id: recipeId }),
      readOnly: true,
    },
    ({ id }) => {
      const items = collectionsForRecipe(ctx, user, id);
      return toolResult(`${items.length} collections, ${items.filter((item) => item.contains).length} contain the recipe`, { items });
    }
  );
}

function registerRecipeChanges(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;
  const importer = createRecipeImporter(ctx);

  defineTool(
    server,
    caller,
    "create_recipe",
    {
      title: "Create a recipe",
      description: "Creates a recipe owned by you (private unless visibility says otherwise) and returns it, including its id. Times are in seconds. Ingredient and step ids are made up if left out.",
      scope: "recipes:write",
      input: recipeInputSchema,
      readOnly: false,
    },
    (input) => {
      const recipe = createRecipe(ctx, user, input);
      return toolResult(`Created recipe "${recipe.title}" with id ${recipe.id}`, { id: recipe.id, recipe });
    }
  );

  defineTool(
    server,
    caller,
    "import_recipe_from_url",
    {
      title: "Read a recipe from a web page",
      description:
        "Fetches a web page and reads the recipe it holds (schema.org JSON-LD), returning it in the format of create_recipe without saving anything. " +
        "Look it over, then pass it to create_recipe to keep it. Fails with a message when the link is not allowed, the page cannot be reached or it has no recipe in a form that can be read. " +
        "Many large sites refuse requests from servers; then read the recipe some other way (for example ask the user to paste it) and use create_recipe.",
      scope: "recipes:write",
      input: z.object({ url: importUrlInputSchema.shape.url.describe("The address of the recipe page (http or https)") }),
      // Saves nothing, but sends a request to an address the caller chooses
      readOnly: true,
      openWorld: true,
    },
    async ({ url }) => {
      limitAction(ctx, `recipeImportUrl:user:${user.id}`, rateLimits.recipeImportUrl);
      const { recipe } = await importer.import(url, { withPicture: false });
      return toolResult(`Read recipe "${recipe.title}" from the page; it is not saved yet`, { recipe });
    }
  );

  defineTool(
    server,
    caller,
    "update_recipe",
    {
      title: "Update a recipe",
      description:
        "Changes one of your recipes and returns it. Send only the fields you want to change; everything else stays as it is. " +
        "Lists are replaced, not merged: to add, change or remove one ingredient or step, call get_recipe first and send the whole ingredientCategories or stepCategories list with your change. " +
        "Keep the ids of existing steps and ingredients, so step pictures and ingredient references stay; a step sent without an id takes the id (and picture) of the step at its place. Labels are set with set_recipe_labels. " +
        "Send the recipe's updatedAt as baseUpdatedAt so a newer version is not overwritten.",
      scope: "recipes:write",
      input: updateInput,
      readOnly: false,
      destructive: true,
    },
    async ({ id, changes, baseUpdatedAt }) => {
      const recipe = await updateRecipe(ctx, user, id, applyRecipePatch(getRecipe(ctx, user, id), changes), baseUpdatedAt);
      return toolResult(`Updated recipe "${recipe.title}"`, { id: recipe.id, recipe });
    }
  );

  defineTool(
    server,
    caller,
    "copy_recipe",
    {
      title: "Copy a recipe",
      description: "Makes a private copy of a recipe you can read (for example someone else's public one) that you own and can change. Returns the copy with its new id.",
      scope: "recipes:write",
      input: z.object({ id: recipeId }),
      readOnly: false,
    },
    async ({ id }) => {
      const recipe = await copyRecipe(ctx, user, id);
      return toolResult(`Copied to recipe "${recipe.title}" with id ${recipe.id}`, { id: recipe.id, recipe });
    }
  );

  defineTool(
    server,
    caller,
    "set_recipe_labels",
    {
      title: "Set your labels on a recipe",
      description: "Replaces your personal labels on a recipe (your own or one you saved) with the given ones. Nobody else sees them. Returns the recipe.",
      scope: "recipes:write",
      input: labelsInput,
      readOnly: false,
      destructive: true,
    },
    ({ id, labelIds }) => {
      const recipe = setRecipeLabels(ctx, user, id, labelIds);
      return toolResult(`Set ${labelIds.length} labels on "${recipe.title}"`, { ...recipe });
    }
  );

  defineTool(
    server,
    caller,
    "delete_recipe",
    { title: "Delete a recipe", description: "Deletes one of your recipes for good, with its pictures. It cannot be undone.", scope: "recipes:write", input: z.object({ id: recipeId }), readOnly: false, destructive: true },
    async ({ id }) => {
      await deleteRecipe(ctx, user, id);
      return toolResult(`Deleted recipe ${id}`, { id, deleted: true });
    }
  );
}

function registerCookingHistoryTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "mark_cooked",
    { title: "Mark a recipe as cooked", description: "Logs that you cooked a recipe, now or at the given time.", scope: "recipes:write", input: cookedInput, readOnly: false },
    ({ id, cookedAt }) => {
      const event = logCooked(ctx, user, id, cookedAt);
      return toolResult(`Marked as cooked at ${event.cookedAt}`, { ...event });
    }
  );

  defineTool(
    server,
    caller,
    "list_cooked",
    {
      title: "List when a recipe was cooked",
      description: "Lists when you and your household members cooked a recipe, latest first (up to 200 entries). own tells which entries are yours.",
      scope: "recipes:read",
      input: z.object({ id: recipeId }),
      readOnly: true,
    },
    ({ id }) => {
      const items = listCooked(ctx, user, id);
      return toolResult(`${items.length} cooked entries`, { items });
    }
  );

  defineTool(
    server,
    caller,
    "list_cooking_history",
    {
      title: "List what was cooked in a time range",
      description: "Lists what you (scope me) or you and your household members (scope household) cooked from a start time up to, but not including, an end time (at most 62 days), latest first, with the recipe of each entry and the totals. Entries of recipes you cannot read are left out. A recipe of another server or a source that is gone has only its title.",
      scope: "recipes:read",
      input: cookingHistoryInput,
      readOnly: true,
    },
    (query) => {
      const history = listCookingHistory(ctx, user, cookingHistoryQuerySchema.parse(query));
      return toolResult(`${history.totals.meals} meals, ${history.totals.recipes} recipes`, history);
    }
  );

  defineTool(
    server,
    caller,
    "delete_cooked_entry",
    { title: "Delete a cooked entry", description: "Deletes one of your own entries from the cooked history of a recipe.", scope: "recipes:write", input: deleteCookedInput, readOnly: false, destructive: true },
    ({ id, eventId }) => {
      deleteCooked(ctx, user, id, eventId);
      return toolResult(`Deleted cooked entry ${eventId}`, { id: eventId, deleted: true });
    }
  );
}
