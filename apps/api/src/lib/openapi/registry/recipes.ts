import type { CookMatch, CookResults, CookSuggestions, SimilarRecipes } from "@risu/shared/cook";
import type { BatchCollectionsResult, BatchDeleteResult, BatchLinksResult, BatchVisibilityResult } from "@risu/shared/recipeBatch";
import { cookQuerySchema, similarQuerySchema } from "@risu/shared/cook";
import { foodSchema } from "@risu/shared/foods/foodData";
import { foodLanguages } from "@risu/shared/foods/foodLanguage";
import { picturePositionSchema } from "@risu/shared/image";
import { recipeLabelsSchema } from "@risu/shared/label";
import { cookedElsewhereInputSchema, cookedInputSchema, cookingHistoryQuerySchema, discoverQuerySchema, importedRecipeSchema, importUrlInputSchema, ratingInputSchema, recipeBaseSchema, recipeCreateSchema, recipeInputSchema, recipeLimits, recipeListQuerySchema, recipeVisibilities } from "@risu/shared/recipe";
import { batchCollectionsSchema, batchLinksSchema, batchRecipesSchema, batchVisibilitySchema, maxBatchRecipes } from "@risu/shared/recipeBatch";
import { createShareLinkSchema } from "@risu/shared/share";
import { z } from "zod";
import { cookingHistorySchema, discoverPageSchema } from "../communitySchemas";
import { tagged } from "../routeDoc";
import { answer, anyObject, cookedEventSchema, createdShareLinkSchema, itemsOf, libraryPageSchema, named, recipeSchema, recipeSummarySchema, savedRecipeSchema, shareLinkSchema, wholeLibrarySchema } from "../schemas";

const recipes = tagged("Recipes");
const library = tagged("Discover and library");
const images = tagged("Images");

const recipeCreate = named("RecipeCreate", z.intersection(recipeInputSchema, recipeCreateSchema));
const recipeUpdate = named("RecipeUpdate", z.intersection(recipeInputSchema, recipeBaseSchema));
const upload = { body: "image", response: recipeSchema, rateLimited: true } as const;
const cooked = itemsOf("CookedEvents", cookedEventSchema);
const cookMatch = answer<CookMatch>()("CookMatch", z.object({
  recipe: recipeSummarySchema,
  uses: z.array(z.string()).describe("The recipe's foods that the foods you have stand for"),
  missing: z.array(z.string()).describe("The recipe's foods that neither what you have nor the staples stand for"),
}));
const cookResults = answer<CookResults>()("CookResults", z.object({ ready: z.array(cookMatch), almost: z.array(cookMatch), twoMissing: z.array(cookMatch), closest: z.array(cookMatch).describe("Only when the other groups together hold fewer than 5: the other recipes missing the fewest foods, up to 10 in all") }));
const similarRecipes = answer<SimilarRecipes>()("SimilarRecipes", z.object({
  picked: z.array(recipeSummarySchema).describe("The picked recipes you can read"),
  matches: z.array(z.object({
    recipe: recipeSummarySchema,
    shares: z.array(z.string()).describe("Up to 4 of its foods that a picked recipe uses too, the most telling first; empty when only the category and the time match"),
  })),
}));

const batchLink = z.object({ id: z.string(), recipeIds: z.array(z.string()) });
const batchLinks = answer<BatchLinksResult>()("BatchLinks", z.object({ added: z.array(batchLink), removed: z.array(batchLink) }));
const allOrNothing = `All or nothing, up to ${maxBatchRecipes} recipes: one that is gone or not open to you answers \`404 recipes_gone\` and nothing happens.`;
const undoByAnswer = "The answer names only what really changed: send `removed` as `add` and `added` as `remove` to undo it.";

export const recipeRoutes = [
  recipes.get("/api/v1/recipes", "List recipes", "optional", {
    description: "Own, household, public or saved recipes (see `scope` and `source`). Visitors only get public recipes, and only when the instance shows public content.",
    query: recipeListQuerySchema,
    response: libraryPageSchema,
  }),
  recipes.post("/api/v1/recipes", "Create a recipe", "session", {
    description:
      "Send a `createId` (made up once per new recipe, letters, digits, - and _, at most 64) to try again safely when an answer got lost: if you already created a recipe with it, the answer is `200` with that recipe as it is now, and nothing is created or changed.",
    body: recipeCreate,
    response: recipeSchema,
    status: 201,
  }),
  recipes.post("/api/v1/recipes/import-url", "Read a recipe from a web page", "session", {
    description:
      "Fetches the page, reads its schema.org Recipe (JSON-LD) and returns it in the format of the editor's JSON import; nothing is saved (send `recipe` to `POST /recipes` to keep it). `cover` is the page's picture as base64, or null. Errors: `invalid_url`, `blocked_target` (addresses on this machine or the local network are refused unless `recipes.import_allow_private_targets` is on), `site_not_found`, `site_refused` (the site turns away automated requests), `page_not_found`, `site_error`, `site_timeout`, `page_too_large`, `not_a_web_page`, `unreachable` (anything else) and `no_recipe_found`. Limited per user.",
    body: importUrlInputSchema,
    response: importedRecipeSchema,
    rateLimited: true,
  }),
  recipes.post("/api/v1/recipes/batch/read", "Get many recipes", "session", { description: `Whole recipes in the order you name them; for keys the read scope is enough. ${allOrNothing}`, body: batchRecipesSchema, response: itemsOf("BatchRecipes", recipeSchema) }),
  recipes.post("/api/v1/recipes/batch/labels", "Put your labels on many recipes or take them off", "session", {
    description: `Of recipes you may label. What is taken off goes first. ${allOrNothing} ${undoByAnswer}`,
    body: batchLinksSchema,
    response: batchLinks,
  }),
  recipes.post("/api/v1/recipes/batch/categories", "Put many of your recipes into categories or take them out", "session", {
    description: `Of your own recipes only (403 otherwise); at most ${recipeLimits.categories} categories per recipe. ${allOrNothing} ${undoByAnswer}`,
    body: batchLinksSchema,
    response: batchLinks,
  }),
  recipes.post("/api/v1/recipes/batch/collections", "Put many recipes into your collections or take them out", "session", {
    description: `\`create\` starts new private collections. A collection that would hold too many answers \`409 collection_full\`. ${allOrNothing} ${undoByAnswer} \`positions\` puts them back where they were.`,
    body: batchCollectionsSchema,
    response: answer<BatchCollectionsResult>()("BatchCollections", z.object({ created: z.array(z.object({ id: z.string(), name: z.string() })), added: z.array(batchLink), removed: z.array(batchLink.extend({ positions: z.array(z.number().int()) })) })),
  }),
  recipes.post("/api/v1/recipes/batch/visibility", "Set who can see many of your recipes", "session", {
    description: `Of your own recipes only (403 otherwise). ${allOrNothing} Send \`before\` as \`changes\` to undo it.`,
    body: batchVisibilitySchema,
    response: answer<BatchVisibilityResult>()("BatchVisibility", z.object({ before: z.array(z.object({ visibility: z.enum(recipeVisibilities), recipeIds: z.array(z.string()) })) })),
  }),
  recipes.post("/api/v1/recipes/batch/delete", "Delete many recipes", "session", {
    description: `Your own recipes are deleted for good; other people's that you saved only leave your saved ones; any other recipe answers 403. ${allOrNothing}`,
    body: batchRecipesSchema,
    response: answer<BatchDeleteResult>()("BatchDelete", z.object({ deleted: z.number().int(), unsaved: z.number().int() })),
  }),
  recipes.get("/api/v1/recipes/:id", "Get a recipe", "optional", { response: recipeSchema }),
  recipes.put("/api/v1/recipes/:id", "Replace a recipe", "session", {
    description:
      "A full replace: send the whole recipe, and keep the step ids so step pictures stay attached. Send `baseUpdatedAt` (the `updatedAt` you read) to get `409 recipe_changed` instead of overwriting a newer version.",
    body: recipeUpdate,
    response: recipeSchema,
  }),
  recipes.delete("/api/v1/recipes/:id", "Delete a recipe", "session"),
  recipes.get("/api/v1/cooked", "List what was cooked in a time range", "session", {
    description:
      "Cooking history for a month view: `from` is included, `to` is not (ISO times with offset, at most 62 days apart). `scope=me` (default) is your own entries, `scope=household` those of your current household members as well. Entries of recipes you cannot read are left out.",
    query: cookingHistoryQuerySchema,
    response: cookingHistorySchema,
  }),
  recipes.post("/api/v1/cooked", "Log that you cooked a recipe from elsewhere", "session", {
    description: "For a recipe of another server or a source you have no copy of: `serverKey` is its `server.key`. It must be in Discover or in your meal plan. For recipes on this server use `POST /api/v1/recipes/:id/cooked`.",
    body: cookedElsewhereInputSchema,
    response: named("CookedElsewhere", z.object({ id: z.string(), cookedAt: z.iso.datetime() })),
    status: 201,
  }),
  recipes.delete("/api/v1/cooked/:id", "Delete one of your entries for a recipe from elsewhere", "session"),
  library.get("/api/v1/cook", "Recipes for what you have at home", "session", {
    description:
      "`foods` are food ids, comma separated (at most 50). Lists the recipes that use at least one of them and miss at most two of their counted foods (ingredients with an amount that is not a small measure), grouped into `ready`, `almost` (one missing) and `twoMissing`; when these hold fewer than 5 together, `closest` adds the recipes that use one of the foods and miss the fewest others, up to 10 in all. A food you have stands for a needed one when it is the same food or one is a kind of the other; your staples count as there. `scope=mine` (default) is your own, household and saved recipes, `everyone` adds the public ones.",
    query: cookQuerySchema,
    response: cookResults,
  }),
  library.get("/api/v1/cook/suggestions", "The foods recipes use most", "session", {
    description: "Food ids to offer for the search above, staples left out: what your library uses most first, then what public recipes use. At most 8 of each group (vegetables; eggs, meat and fish; dairy; cupboard).",
    response: answer<CookSuggestions>()("CookSuggestions", z.object({ foodIds: z.array(z.string()) })),
  }),
  library.get("/api/v1/cook/similar", "Recipes like others", "optional", {
    description:
      "`recipes` are recipe ids, comma separated (at most 20). Lists the recipes most like them, best first: by the foods they share (rare ones say more than onions; staples and small measures do not count), a shared category and a similar total time. Recipes you cannot read are ignored as if they did not exist. `scope=everyone` (default) is your library and the public recipes, `mine` your library only. Visitors get public recipes, and only when the instance shows public content.",
    query: similarQuerySchema,
    response: similarRecipes,
  }),
  recipes.get("/api/v1/recipes/:id/cooked", "List the times a recipe was cooked", "session", { response: cooked }),
  recipes.post("/api/v1/recipes/:id/cooked", "Log that a recipe was cooked", "session", { body: cookedInputSchema, bodyOptional: true, response: cookedEventSchema, status: 201 }),
  recipes.delete("/api/v1/recipes/:id/cooked/:eventId", "Delete one of your cooked entries", "session"),
  recipes.put("/api/v1/recipes/:id/labels", "Set your labels on a recipe", "session", { body: recipeLabelsSchema, response: recipeSchema }),
  recipes.put("/api/v1/recipes/:id/save", "Save someone else's public recipe", "session", { response: recipeSchema }),
  recipes.delete("/api/v1/recipes/:id/save", "Remove a saved recipe", "session"),
  recipes.put("/api/v1/recipes/:id/rating", "Rate a recipe", "session", { body: ratingInputSchema, response: recipeSchema }),
  recipes.delete("/api/v1/recipes/:id/rating", "Remove your rating", "session", { response: recipeSchema }),
  recipes.get("/api/v1/recipes/:id/collections", "Collections a recipe is in", "session", { response: itemsOf("RecipeCollections") }),
  recipes.get("/api/v1/recipes/:id/share-links", "List the share links of a recipe", "session", { description: "Links that are not revoked, newest first, each with its `url` to copy it again.", response: itemsOf("ShareLinks", shareLinkSchema) }),
  recipes.post("/api/v1/recipes/:id/share-links", "Create a share link", "session", { body: createShareLinkSchema, bodyOptional: true, response: createdShareLinkSchema, status: 201 }),
  recipes.delete("/api/v1/recipes/:id/share-links/:linkId", "Revoke a share link", "session"),
  recipes.post("/api/v1/recipes/:id/copy", "Copy a recipe into your own", "session", { response: recipeSchema, status: 201 }),
  recipes.put("/api/v1/recipes/:id/cover", "Upload the cover image", "session", upload),
  recipes.put("/api/v1/recipes/:id/cover/position", "Set which part of the cover shows", "session", {
    description: "In percent, for the places that crop the picture (lists, cards, the top of the recipe); 404 while the recipe has no cover. A new cover is centred again.",
    body: picturePositionSchema,
    response: recipeSchema,
  }),
  recipes.delete("/api/v1/recipes/:id/cover", "Remove the cover image", "session", { response: recipeSchema }),
  recipes.put("/api/v1/recipes/:id/steps/:stepId/picture", "Upload a step picture", "session", upload),
  recipes.delete("/api/v1/recipes/:id/steps/:stepId/picture", "Remove a step picture", "session", { response: recipeSchema }),
  library.get("/api/v1/discover", "Search public recipes", "optional", {
    description: "Public recipes of active members; `q` is a full-text search. Without `sort` the best rated come first (unrated last), or with `q` the best match. `from` adds the public recipes of the servers in your communities (`everywhere`) or asks only for those of one community (its id); such a recipe has a `server` and is opened with `GET /communities/servers/:key/recipes/:id`. `everywhere` also adds the recipes of the sources in `GET /sources`, and `from` can be the `key` of one of them; those are opened with `GET /sources/:key/recipes/:id`. Visitors only ever get this server's recipes.",
    query: discoverQuerySchema,
    response: discoverPageSchema,
  }),
  library.get("/api/v1/library", "Your whole library in one response", "session", {
    description:
      "Your own recipes, the Household and Public recipes of your household and the ones you saved, as summaries (each recipe once, newest first), plus `stubs` for saved recipes that are gone or no longer public. Nothing is paged or filtered: this is what the web app filters and sorts itself. Answered with an ETag: send it back in `If-None-Match` for a 304 while nothing changed.",
    response: wholeLibrarySchema,
  }),
  library.get("/api/v1/saved", "List saved recipes", "session", { description: "Recipes you saved; ones that are gone or no longer public stay as stubs, and `deletedAt` tells the deleted ones apart.", response: itemsOf("SavedRecipes", savedRecipeSchema) }),
  library.post("/api/v1/saved/:id/request-public", "Ask the owner to make a saved recipe public again", "session", { rateLimited: true, description: "Once a week per recipe (429 with `Retry-After` after that).", response: anyObject, status: 201 }),
  images.get("/api/v1/images/recipes/:id/cover", "Recipe cover image", "optional", { contentType: "image/*" }),
  images.get("/api/v1/images/recipes/:id/cover-thumb", "Recipe cover thumbnail", "optional", { contentType: "image/*" }),
  images.get("/api/v1/images/recipes/:id/steps/:stepId", "Step picture", "optional", { contentType: "image/*" }),
  images.get("/api/v1/images/avatars/:userId", "Avatar of a user", "optional", { contentType: "image/*" }),
  library.get("/api/v1/categories", "List categories", "optional", { response: z.array(anyObject).describe("Categories in display order") }),
  library.get("/api/v1/foods", "List the foods ingredients can link to", "session", {
    description: "Names and spellings by language (one a food is not translated into is left out), picture and aisle of every food, the words that never link on their own (`ambiguous`) and what some of them mean by how a line is measured (`hints`: language, word, then `spice`, `fresh` or `count` to a food id), for matching and suggesting as the editor does. `uses` counts recipes (private ones only once at least 3 people use the food). Answered with an ETag: send it back in `If-None-Match` for a 304 while nothing changed.",
    response: named(
      "FoodNamesList",
      z.object({
        foods: z.array(z.object({ id: z.string(), names: z.partialRecord(z.enum(foodLanguages), anyObject), parent: z.string().nullable(), image: z.string().nullable(), aisle: z.string(), contains: foodSchema.shape.contains.describe("Its own allergens and animal products or its broader food's; null when it is not checked yet"), uses: z.number().int() })),
        ambiguous: z.record(z.string(), z.array(z.string())),
        hints: z.record(z.string(), z.record(z.string(), z.record(z.string(), z.string()))),
      })
    ),
  }),
  library.get("/api/v1/labels", "List labels", "optional", { response: z.array(anyObject).describe("Labels sorted by text, any case") }),
];
