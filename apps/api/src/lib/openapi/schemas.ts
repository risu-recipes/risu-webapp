import type { ApiKey, CreatedApiKey } from "@risu/shared/apiKey";
import type { DietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import type { ImportInfo, ImportJob, ImportPreview } from "@risu/shared/import";
import type { PublicInstance } from "@risu/shared/instance";
import type { CookedEvent, CookingHistory, LinkedFood, Recipe, RecipeNutrition, RecipeStub, RecipeSummary, SavedRecipe } from "@risu/shared/recipe";
import type { CreatedShareLink, MyShareLink, ShareLink } from "@risu/shared/share";
import type { PublicUser, UserProfile } from "@risu/shared/user";
import type { UsernameAvailability } from "@risu/shared/username";
import { apiKeyInputSchema, apiKeyScopeSchema } from "@risu/shared/apiKey";
import { diets, foodContents } from "@risu/shared/foods/contents";
import { foodAisles, nutrientKeys } from "@risu/shared/foods/foodData";
import { picturePositionSchema } from "@risu/shared/image";
import { importStates, importWarningCodes } from "@risu/shared/import";
import { nutritionBases, recipeFieldsSchema } from "@risu/shared/recipe";
import { unitSystems } from "@risu/shared/units";
import { planViews, themes, userRoles } from "@risu/shared/user";
import { z } from "zod";

const names = new Map<z.ZodType, string>();

export function named<T extends z.ZodType>(name: string, schema: T): T {
  names.set(schema, name);
  return schema;
}

export function schemaName(schema: z.ZodType): string | undefined {
  return names.get(schema);
}

/** The compiler checks the schema against `T`, so the document cannot fall behind. */
export function answer<T>() {
  return <S extends z.ZodType<T>>(name: string, schema: S): S => named(name, schema);
}

/** For answers whose shape is not spelled out in the document yet */
export const anyObject = named("AnyObject", z.looseObject({}));

const owner = z.object({ id: z.string(), username: z.string().describe("The profile is at /u/:username in the web app"), displayName: z.string() });

const recipeMeta = {
  id: z.string(),
  owner,
  totalTime: z.number().int().describe("Prep plus cooking time, seconds"),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  hasCover: z.boolean(),
  coverPosition: picturePositionSchema.describe("Which part of the cover shows where it is cropped, in percent from the left and the top; 50 and 50 is the centre"),
  stepPictureIds: z.array(z.string()),
  imageVersion: z.number().int(),
  labelIds: z.array(z.string()).describe("The viewer's own labels"),
  lastCookedAt: z.iso.datetime().nullable(),
  saved: z.boolean(),
  basedOn: z
    .object({
      recipeId: z.string(),
      ownerId: z.string(),
      title: z.string(),
      ownerName: z.string(),
      ownerUsername: z.string().nullable().describe("For the link to /u/:username; null once the owner's account is gone"),
      available: z.boolean(),
      serverKey: z.string().nullable().describe("The server the original is on, for a copy of a recipe from a community; null for this server"),
    })
    .nullable(),
  community: z.object({ average: z.number().nullable(), count: z.number().int(), mine: z.number().int().nullable() }),
};

export const linkedFoodSchema = answer<LinkedFood>()(
  "LinkedFood",
  z.object({
    id: z.string(),
    name: z.string().describe("In the recipe's language (English for languages foods have no names in)"),
    image: z.string().nullable().describe("The ingredient name of TheMealDB its picture is looked up by: the food's own, else its English name"),
    aisle: z.enum(foodAisles).describe("Its aisle, whose icon stands in when the picture cannot be shown"),
    chosen: z.boolean().describe("Whether the owner chose it (the ingredient's `food`), rather than it being matched by the name"),
  })
);

export const ingredientFoodsSchema = z.record(z.string(), linkedFoodSchema).describe("The food each linked ingredient stands for, by ingredient id; unlinked ingredients are left out");

export const recipeNutritionSchema = answer<RecipeNutrition | null>()(
  "RecipeNutrition",
  z
    .object({
      per: z
        .enum(nutritionBases)
        .describe("serving: per serving (amountsTo is a number of servings, or a number without a unit). unit: per one of amountsTo (\"1 of 12 cookies\"). recipe: the whole recipe (amountsTo.amount is 0)"),
      values: z
        .object(Object.fromEntries(nutrientKeys.map((key) => [key, z.number()])) as Record<(typeof nutrientKeys)[number], z.ZodNumber>)
        .describe("kcal rounded to tens from 100 up, to whole kcal below; grams to one decimal under 10 g, else whole grams. A value a food does not have counts as 0"),
      counted: z.number().int().describe("Ingredients with an amount whose food has nutrition and whose weight is known"),
      total: z.number().int().describe("Ingredients with an amount; ingredients without one (\"salt to taste\"), and small measures that cannot be counted (\"1 pinch\" of something unknown), count neither way"),
    })
    .nullable()
    .describe("An estimate from the per-100 g values of the linked foods; null when less than 80% of the ingredients (or of their known weight) are counted")
);

export const cookedEventSchema = answer<CookedEvent>()(
  "CookedEvent",
  z.object({
    id: z.string(),
    recipeId: z.string(),
    userId: z.string(),
    userName: z.string().describe("Display name of whoever cooked it"),
    username: z.string().nullable().describe("For the link to /u/:username; null for the placeholder of deleted accounts"),
    cookedAt: z.iso.datetime(),
    own: z.boolean().describe("Only your own entries can be deleted"),
  })
);

export const myCopyIdSchema = z.string().nullable().describe("Your own copy of this recipe, the newest one; null when you have none");

export const dietaryNeedsAnswer = answer<DietaryNeeds>()(
  "DietaryNeeds",
  z.object({
    diet: z.enum(diets).nullable().describe("Null is no special diet"),
    avoids: z.array(z.enum(foodContents)).describe("Allergies, and what the person never eats"),
  })
);

export const unsuitableSchema = z.array(z.enum(foodContents)).describe("What in the recipe does not suit your diet and allergies. Ingredients the food list does not know, or has not been told the contents of, count as suitable");

export const recipeSchema = answer<Recipe>()("Recipe", recipeFieldsSchema.extend({ ...recipeMeta, ingredientFoods: ingredientFoodsSchema, nutrition: recipeNutritionSchema, unsuitable: unsuitableSchema, myCopyId: myCopyIdSchema }));

export const recipeSummarySchema = answer<RecipeSummary>()(
  "RecipeSummary",
  recipeFieldsSchema.omit({ ingredientCategories: true, stepCategories: true, note: true, sources: true }).extend(recipeMeta)
);

export const cookingHistorySchema = answer<CookingHistory>()(
  "CookingHistory",
  z.object({
    scope: z.enum(["me", "household"]),
    items: z.array(
      z.object({
        id: z.string(),
        cookedAt: z.iso.datetime(),
        cook: z.object({ userId: z.string(), name: z.string(), username: z.string().nullable().describe("For the link to /u/:username; null for the placeholder of deleted accounts"), own: z.boolean() }),
        recipe: recipeSummarySchema,
      })
    ),
    totals: z.object({ meals: z.number().int(), recipes: z.number().int().describe("Distinct recipes") }),
  })
);

export const recipeStubSchema = answer<RecipeStub>()(
  "RecipeStub",
  z.object({
    id: z.string(),
    title: z.string().describe("The last title the saver could see"),
    owner,
    available: z.literal(false),
    savedAt: z.iso.datetime(),
    deletedAt: z.iso.datetime().nullable().describe("When the owner deleted the recipe; null while it exists but is private or no longer shared"),
  })
);

export const savedRecipeSchema = answer<SavedRecipe>()(
  "SavedRecipe",
  z.object({
    recipeId: z.string(),
    title: z.string(),
    owner,
    available: z.boolean(),
    savedAt: z.iso.datetime(),
    requestedAt: z.iso.datetime().nullable().describe("When you last asked the owner to make it public again"),
    deletedAt: z.iso.datetime().nullable().describe("When the owner deleted the recipe; a deleted recipe cannot be asked back"),
    askable: z.boolean().describe("Whether asking the owner to make it public again can change anything; false for a deleted recipe or account, and for one that is still public but hidden for now"),
  })
);

export function pageOf<T extends z.ZodType>(name: string, item: T) {
  return named(name, z.object({ items: z.array(item), total: z.number().int(), page: z.number().int(), pageSize: z.number().int() }));
}

export const recipePageSchema = pageOf("RecipePage", recipeSummarySchema);

/** With `scope=all`, gone or private saved recipes follow as stubs */
export const libraryPageSchema = pageOf("LibraryPage", z.union([recipeSummarySchema, recipeStubSchema]));

export const wholeLibrarySchema = named("Library", z.object({ recipes: z.array(recipeSummarySchema), stubs: z.array(recipeStubSchema) }));

export const userProfileSchema = answer<UserProfile>()(
  "UserProfile",
  z.object({
    id: z.string(),
    username: z.string(),
    displayName: z.string(),
    avatarUrl: z.string().nullable(),
    bio: z.string().nullable(),
    memberSince: z.iso.datetime(),
    publicRecipeCount: z.number().int(),
    recipes: recipePageSchema,
  })
);

export const usernameAvailabilitySchema = answer<UsernameAvailability>()(
  "UsernameAvailability",
  z.object({
    username: z.string().describe("As it would be stored: trimmed, lower case"),
    available: z.boolean(),
    reason: z.enum(["tooShort", "tooLong", "invalid", "reserved", "taken"]).nullable(),
  })
);

export const apiKeySchema = answer<ApiKey>()(
  "ApiKey",
  z.object({
    id: z.string(),
    name: z.string(),
    prefix: z.string().describe("The start of the key, e.g. risu_4f2a9c1d"),
    scopes: z.array(apiKeyScopeSchema),
    expiresAt: z.iso.datetime().nullable(),
    lastUsedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
  })
);

named("ApiKeyInput", apiKeyInputSchema);

export const apiKeyListSchema = named("ApiKeyList", z.object({ keys: z.array(apiKeySchema) }));

export const createdApiKeySchema = answer<CreatedApiKey>()("CreatedApiKey", z.object({ key: apiKeySchema, secret: z.string().describe("Shown only once") }));

export const healthSchema = named("Health", z.object({ status: z.enum(["ok", "error"]), version: z.string(), database: z.string() }));

export const publicUserSchema = answer<PublicUser>()(
  "PublicUser",
  z.object({
    id: z.string(),
    email: z.string(),
    name: z.string(),
    username: z.string(),
    displayName: z.string().nullable(),
    bio: z.string().nullable(),
    locale: z.string().nullable(),
    timezone: z.string().nullable(),
    units: z.enum(unitSystems),
    theme: z.enum(themes),
    showNutrition: z.boolean().describe("Whether the web app shows the nutrition estimate on recipe pages"),
    planView: z.enum(planViews).describe("How the web app shows the meal plan"),
    image: z.string().nullable(),
    role: z.enum(userRoles),
    emailVerified: z.boolean(),
    twoFactorEnabled: z.boolean(),
    createdAt: z.iso.datetime(),
  })
);

export const meSchema = named("Me", z.object({ user: publicUserSchema }));

export const publicInstanceSchema = answer<PublicInstance>()(
  "PublicInstance",
  z.object({
    instanceName: z.string(),
    defaultLanguage: z.string(),
    registration: z.enum(["open", "invite", "closed"]),
    publicContent: z.boolean(),
    needsSetup: z.boolean(),
    passwordLogin: z.boolean(),
    emailEnabled: z.boolean(),
    apiEnabled: z.boolean().describe("`api.enabled`: personal API keys work"),
    mcpEnabled: z.boolean().describe("`mcp.enabled`: the MCP endpoint is there"),
    webhooksEnabled: z.boolean().describe("`webhooks.enabled`"),
    communitiesEnabled: z.boolean().describe("`communities.enabled`"),
    publicUrl: z.string().describe("`server.public_url`, the address to give AI apps for MCP"),
    oidcProviders: z.array(z.object({ id: z.string(), name: z.string(), icon: z.string() })),
    version: z.string().describe("The release the server runs, e.g. `1.0.0`"),
    build: z.string().describe("Tells one build of the web app from another"),
    demo: z.object({ email: z.string(), password: z.string() }).nullable().describe("The login of a public demo; null unless `demo.enabled`"),
  })
);

export const shareLinkSchema = answer<ShareLink>()(
  "ShareLink",
  z.object({
    id: z.string(),
    recipeId: z.string(),
    url: z.string().nullable().describe("`<public_url>/s/<token>`, to copy the link again; only for the person who made it, and with an API key only when it has `share_links:write` as well; null otherwise"),
    createdAt: z.iso.datetime(),
    expiresAt: z.iso.datetime().nullable(),
    expired: z.boolean().describe("Whether `expiresAt` has passed; such links stay listed until they are revoked"),
  })
);

export const createdShareLinkSchema = answer<CreatedShareLink>()("CreatedShareLink", z.object({ link: shareLinkSchema, token: z.string(), url: z.string().describe("`<public_url>/s/<token>`") }));

export const myShareLinkSchema = answer<MyShareLink>()("MyShareLink", shareLinkSchema.extend({ recipe: z.object({ id: z.string(), title: z.string() }) }));

export const itemsOf = (name: string, item: z.ZodType = anyObject) => named(name, z.object({ items: z.array(item) }));

const importCounts = z.object({ recipes: z.number().int(), pictures: z.number().int(), collections: z.number().int(), cooked: z.number().int(), ratings: z.number().int(), planEntries: z.number().int(), shoppingItems: z.number().int() });

export const importInfoSchema = answer<ImportInfo>()("ImportInfo", z.object({ maxSizeMb: z.number().describe("storage.max_import_mb"), formats: z.array(z.string()) }));

export const importPreviewSchema = answer<ImportPreview>()("ImportPreview", z.object({
  id: z.string(),
  fileName: z.string(),
  sizeBytes: z.number().int(),
  format: z.string().describe("risu-export, risu-recipes, schema-org, nextcloud, mealie, tandoor or paprika"),
  source: z.object({ name: z.string().nullable(), exportedAt: z.string().nullable() }),
  counts: importCounts,
  duplicates: z.array(z.string()).describe("Titles one of your own recipes already has"),
  duplicateCount: z.number().int().describe("How many recipes of the file have one of those titles"),
  offers: z.object({ collections: z.boolean(), history: z.boolean(), planning: z.boolean() }).describe("The switches the file has content for"),
  warnings: z.array(z.object({ code: z.enum(importWarningCodes), count: z.number().int() })),
}));

const progressPart = z.object({ done: z.number().int(), total: z.number().int() });

export const importJobSchema = answer<ImportJob>()("ImportJob", z.object({
  id: z.string(),
  state: z.enum(importStates),
  preview: importPreviewSchema,
  progress: z.object({ recipes: progressPart, pictures: progressPart }).nullable(),
  summary: z.object({
    imported: z.object({ recipes: z.number().int(), pictures: z.number().int(), collections: z.number().int(), cooked: z.number().int(), ratings: z.number().int(), labels: z.number().int(), newCategories: z.number().int(), planEntries: z.number().int(), shoppingItems: z.number().int() }),
    skipped: z.object({ duplicates: z.array(z.string()), recipes: z.number().int(), pictures: z.number().int(), categories: z.number().int(), labels: z.number().int(), savedRecipes: z.number().int(), savedCollections: z.number().int(), otherEntries: z.number().int() }),
  }).nullable(),
}));
