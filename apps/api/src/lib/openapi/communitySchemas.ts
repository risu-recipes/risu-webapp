import type { CommunityRecipe, CommunityRecipeSummary } from "@risu/shared/community";
import type { PlannedRecipeView } from "@risu/shared/mealPlan";
import type { CookingHistory } from "@risu/shared/recipe";
import { picturePositionSchema } from "@risu/shared/image";
import { recipeFieldsSchema } from "@risu/shared/recipe";
import { z } from "zod";
import { answer, ingredientFoodsSchema, myCopyIdSchema, pageOf, recipeNutritionSchema, recipeSummarySchema, unsuitableSchema } from "./schemas";

export const communityServerSchema = z.object({ key: z.string().describe("The server's public key, which stays when its name or address changes; starts with `source.` for a recipe source"), name: z.string() });

const communityRecipeMeta = {
  id: z.string(),
  server: communityServerSchema,
  ownerName: z.string(),
  categoryIds: z.array(z.string()).describe("The categories of this server with the same names"),
  otherCategories: z.array(z.string()).describe("Names of its categories that this server does not have"),
  stars: z.object({ average: z.number().nullable(), count: z.number().int() }).describe("What the people of its own server gave it; nobody else can rate it"),
  myCopyId: myCopyIdSchema,
};

const pictures = {
  coverUrl: z.string().nullable().describe("Through this server, so the other one never sees who looks at it"),
  coverThumbUrl: z.string().nullable(),
  coverPosition: picturePositionSchema,
};

const communityRecipeSummarySchema = answer<CommunityRecipeSummary>()(
  "CommunityRecipeSummary",
  recipeFieldsSchema.pick({ title: true, description: true, language: true, difficulty: true, prepTime: true, cookingTime: true }).extend({ ...communityRecipeMeta, ...pictures, totalTime: z.number().int(), createdAt: z.iso.datetime() })
);

/** One with a `server` is from another server or a source */
export const discoverRecipeSchema = z.union([recipeSummarySchema, communityRecipeSummarySchema]);

/** With `from`, recipes of other servers */
export const discoverPageSchema = pageOf("DiscoverPage", discoverRecipeSchema);

export const cookingHistorySchema = answer<CookingHistory>()(
  "CookingHistory",
  z.object({
    scope: z.enum(["me", "household"]),
    items: z.array(
      z.object({
        id: z.string(),
        cookedAt: z.iso.datetime(),
        cook: z.object({ userId: z.string(), name: z.string(), username: z.string().nullable().describe("For the link to /u/:username; null for the placeholder of deleted accounts"), own: z.boolean() }),
        title: z.string(),
        recipe: discoverRecipeSchema.nullable().describe("Null for a recipe of another server or a source that Discover no longer has"),
      })
    ),
    totals: z.object({ meals: z.number().int(), recipes: z.number().int().describe("Distinct recipes") }),
  })
);

export const communityRecipeSchema = answer<CommunityRecipe>()(
  "CommunityRecipe",
  recipeFieldsSchema.omit({ visibility: true, categoryIds: true, rating: true }).extend({
    ...communityRecipeMeta,
    ...pictures,
    originalUrl: z.string().nullable().describe("The recipe's page at its source; null for recipes of other servers"),
    owner: z.object({ displayName: z.string() }),
    totalTime: z.number().int(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    stepPictureUrls: z.record(z.string(), z.string()).describe("By step id, only for steps that have a picture"),
    ingredientFoods: ingredientFoodsSchema,
    nutrition: recipeNutritionSchema,
    unsuitable: unsuitableSchema,
  })
);

export const plannedRecipeSchema = answer<PlannedRecipeView>()(
  "PlannedRecipe",
  communityRecipeSchema.extend({ isInDiscover: z.boolean().describe("False when its server or source is gone or no longer has it") })
);
