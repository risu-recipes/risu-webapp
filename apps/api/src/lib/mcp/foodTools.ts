import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { foodInputSchema, foodSpellingInputSchema, inputNamesSchema } from "@risu/shared/foods/foodApi";
import { foodAisles, foodIdSchema, foodSchema, foodUnitsSchema, nutritionSchema } from "@risu/shared/foods/foodData";
import { fallbackFoodLanguage, foodLanguages } from "@risu/shared/foods/foodLanguage";
import { recipeBaseSchema } from "@risu/shared/recipe";
import { z } from "zod";
import { addFoodSpelling, createFood } from "../foods/adminFoods";
import { maxFoodSearchResults, searchFoodSummaries } from "../foods/foodSummaries";
import { unmatchedFoodNames } from "../foods/unmatched";
import { linkIngredientFoods, listUnlinkedIngredients } from "../recipes/ingredientLinks";
import { defineTool, idInput, toolResult } from "./defineTool";
import { recipeId } from "./recipeTools";

/** Repeated in every description, so a model sees it anywhere */
const workflow = "To link a whole library: list_unlinked_ingredients, then search_foods for the ones without a fitting candidate, then link_ingredient_foods.";

const foodId = idInput("The id of a food, as search_foods returns it");
const language = z.enum(foodLanguages).optional().describe(`The language whose names count most; ${fallbackFoodLanguage} if left out`);

const searchInput = z.object({
  q: z.string().trim().min(1).max(100).describe("A food name or a part of it, in any language"),
  language,
});

const unlinkedInput = z.object({
  recipeId: recipeId.optional().describe("Only this recipe (one of yours); all of your recipes if left out"),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(200).default(50),
});

const linkInput = z.object({
  recipeId,
  links: z
    .array(
      z.object({
        ingredientId: idInput("The id of the ingredient, as get_recipe or list_unlinked_ingredients returns it"),
        food: idInput("A food id from search_foods; \"none\" for an ingredient that is no food (water, a sauce of the recipe); \"auto\" to match it by its name again"),
      })
    )
    .min(1)
    .max(300)
    .refine((links) => new Set(links.map((link) => link.ingredientId)).size === links.length, "Each ingredient may appear only once")
    .describe("The ingredients to change; every other ingredient stays as it is"),
  baseUpdatedAt: recipeBaseSchema.shape.baseUpdatedAt.describe("The updatedAt of the recipe as you read it; the change is refused if the recipe changed since"),
});

const names = inputNamesSchema.extend({
  name: inputNamesSchema.shape.name.describe("The name, singular (\"Red onion\")"),
  plural: inputNamesSchema.shape.plural.describe("The plural (\"Red onions\"); the name if left out"),
  spellings: inputNamesSchema.shape.spellings.describe("Other names and spellings that should link to the food"),
});

const createFoodInput = z.object({
  names: z.partialRecord(z.enum(foodLanguages), names).describe("Names by language; one language is enough, and only one you know the name in"),
  aisle: z.enum(foodAisles).describe("The shopping list aisle"),
  contains: foodSchema.shape.contains.describe("The allergens and animal products it contains; [] for none of them; left out, those of its parent count, or the food waits for an admin to check it. Leave out if you are not sure"),
  parent: foodIdSchema.optional().describe("A broader food it is a kind of (onion for red onion), from search_foods"),
  units: foodUnitsSchema.optional().describe("Grams per count unit, such as {\"piece\": 150}"),
  density: foodSchema.shape.density.optional().describe("Grams per millilitre"),
  nutrition: nutritionSchema.optional().describe("Per 100 g; leave out what you do not know"),
  keepsDays: foodSchema.shape.keepsDays.optional().describe("Roughly how many days it keeps at home"),
});

export function registerFoodTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "search_foods",
    {
      title: "Search foods",
      description: `Finds foods ingredients can link to (at most ${maxFoodSearchResults}, best first), with their names by language (one a food is not translated into is left out), aisle and broader food (parent). alsoKnownAs is the spelling a food was found by. ${workflow}`,
      scope: "recipes:read",
      input: searchInput,
      readOnly: true,
    },
    ({ q, language: lang }) => {
      const items = searchFoodSummaries(ctx, q, lang);
      return toolResult(`${items.length} foods`, { items });
    }
  );

  defineTool(
    server,
    caller,
    "list_unlinked_ingredients",
    {
      title: "List ingredients without a food",
      description:
        "Lists the ingredients of your own recipes that link to no food (neither chosen nor matched by their name, and not set to \"none\"), oldest recipe first, with up to 3 candidate foods each. " +
        `get_recipe shows each ingredient's food in ingredientFoods (chosen tells a picked food from a matched one). ${workflow}`,
      scope: "recipes:read",
      input: unlinkedInput,
      readOnly: true,
    },
    (query) => {
      const page = listUnlinkedIngredients(ctx, user, query);
      return toolResult(`${page.total} unlinked ingredients, page ${page.page}`, { ...page });
    }
  );

  defineTool(
    server,
    caller,
    "link_ingredient_foods",
    {
      title: "Link ingredients to foods",
      description:
        "Sets the food of some ingredients of one of your recipes: a food id, \"none\" for no food, or \"auto\" to match by the name again. Only the ingredients listed change. " +
        `Returns each listed ingredient's food afterwards (null when it has none). ${workflow}`,
      scope: "recipes:write",
      input: linkInput,
      readOnly: false,
    },
    async (input) => {
      const result = await linkIngredientFoods(ctx, user, input);
      return toolResult(`Linked ${input.links.length} ingredients`, { id: input.recipeId, ...result });
    }
  );
}

export function registerAdminFoodTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "list_unmatched_food_names",
    {
      title: "List ingredient names no food matches",
      description:
        "Lists ingredient names of all recipes that match no food, most common first, with a suggested food where one fits. Never says which recipes they are in: names only in private recipes are listed once at least 3 people use them. " +
        "Add a name as a spelling of a food with add_food_spelling, or make a new food with create_food; recipes are matched again right after.",
      scope: "admin:read",
      input: z.object({ limit: z.number().int().min(1).max(500).default(100).describe("At most this many names") }),
      readOnly: true,
      admin: true,
    },
    ({ limit }) => {
      const { items, total } = unmatchedFoodNames(ctx, { limit });
      return toolResult(`${total} unmatched names`, { items, total });
    }
  );

  defineTool(
    server,
    caller,
    "add_food_spelling",
    {
      title: "Add a spelling to a food",
      description: "Adds another name or spelling to a food, so ingredients written that way link to it in every recipe. A spelling the food already has changes nothing, and in a language the food has no name in it keeps the name it is shown by there. Returns the food.",
      scope: "admin:write",
      input: z.object({ id: foodId, language: foodSpellingInputSchema.shape.language, spelling: foodSpellingInputSchema.shape.spelling }),
      readOnly: false,
      admin: true,
    },
    ({ id, language: lang, spelling }) => {
      const food = addFoodSpelling(ctx, user.id, id, lang, spelling);
      return toolResult(`Added "${spelling}" to ${id}`, { ...food });
    }
  );

  defineTool(
    server,
    caller,
    "create_food",
    {
      title: "Create a food",
      description: "Creates a food of this instance that ingredients can link to, as the admin area does. Search with search_foods first so there is no second food for the same thing. Returns the food with its new id.",
      scope: "admin:write",
      input: createFoodInput,
      readOnly: false,
      admin: true,
    },
    (input) => {
      const food = createFood(ctx, user.id, foodInputSchema.parse(input));
      return toolResult(`Created food ${food.food.id}`, { ...food });
    }
  );
}
