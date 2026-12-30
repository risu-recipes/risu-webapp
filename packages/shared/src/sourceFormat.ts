import { z } from "zod";
import { itemIdPattern, recipeFieldsSchema, recipeLimits } from "./recipe";

/** The format of recipe sources at an address (docs/recipe-sources.md). Unknown fields are dropped */

export const sourceFormatVersion = 1;
/** Read below an address without a path */
export const sourceFileName = "risu-recipes.json";
export const maxSourceRecipes = 10_000;

/** Relative addresses count from the file's own */
const linkSchema = z.string().min(1).max(recipeLimits.sourceUrl);

export const sourcePageSchema = z.object({
  format: z.literal("risu-recipes"),
  version: z.literal(sourceFormatVersion),
  name: z.string().trim().min(1).max(60),
  /** Parsed one by one, so one bad recipe hides no others */
  recipes: z.array(z.unknown()).max(maxSourceRecipes),
  /** The rest of a long list */
  next: linkSchema.optional(),
});

export const sourceRecipeSchema = recipeFieldsSchema.omit({ visibility: true, rating: true, categoryIds: true }).extend({
  id: z.string().regex(itemIdPattern),
  author: z.string().trim().max(200).default(""),
  /** Names; the ones a server has too count as its own */
  categories: z.array(z.string().trim().min(1).max(100)).max(recipeLimits.categories).default([]),
  /** The recipe's page */
  url: linkSchema.optional(),
  picture: linkSchema.optional(),
  /** By step id */
  stepPictures: z.record(z.string().regex(itemIdPattern), linkSchema).default({}),
  createdAt: z.iso.datetime().optional(),
  updatedAt: z.iso.datetime().optional(),
});
