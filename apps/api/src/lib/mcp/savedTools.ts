import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { ratingInputSchema } from "@risu/shared/recipe";
import { z } from "zod";
import { rateRecipe, unrateRecipe } from "../recipes/ratings";
import { getRecipe } from "../recipes/recipeView";
import { listSaved, requestPublic, saveRecipe, unsaveRecipe } from "../recipes/saved";
import { defineTool, toolResult } from "./defineTool";
import { recipeId } from "./recipeTools";

const rateInput = z.object({ id: recipeId, stars: ratingInputSchema.shape.stars.describe("1 to 5 stars") });

/** Saved recipes and stars, on the recipes of other people */
export function registerSavedTools(server: McpServer, caller: McpCaller): void {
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
