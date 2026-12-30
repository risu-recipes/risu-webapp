import type { CommunityRecipe, CommunityRecipeSummary } from "@risu/shared/community";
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

/** With `from`, recipes of other servers */
export const discoverPageSchema = pageOf("DiscoverPage", z.union([recipeSummarySchema, communityRecipeSummarySchema]));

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
