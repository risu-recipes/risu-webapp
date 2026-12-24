import type { RecipeInput } from "./recipe";

/** What both readers have to find in an example; `categories` by name, `language` undefined when the example names none that can be used */
interface ReadRecipe extends Omit<RecipeInput, "visibility" | "categoryIds" | "language"> {
  language: string | undefined;
  categories: string[];
}

/**
 * Recipes in the JSON format of the editor and the AI instructions, for tests: it has two readers, the strict one of the
 * editor (`recipeSchema.ts` in the web app) and the lenient one of the import from a file (`risuRecipes.ts` in the API).
 * Both must read these alike. What only one of them takes ("2" as an amount, a list of recipes) stays in its own tests.
 */
export const recipeJsonExamples: { name: string; json: Record<string, unknown>; read: ReadRecipe }[] = [
  {
    name: "a recipe with every field",
    json: {
      title: "Onion soup",
      description: "From the oven.",
      language: "de",
      categories: [{ name: "Dinner" }, { id: "c2", name: "Quick" }],
      difficulty: 2,
      rating: 4,
      prepTime: 900,
      cookingTime: 2700,
      amountsTo: { amount: 4, unit: "bowls" },
      ingredientCategories: [
        { name: "Soup", ingredients: [{ id: "i1", name: "Onion", amount: 1.5, unit: "kg", scales: true, info: "sliced", food: "onion" }, { id: "i2", name: "Salt", amount: 0, unit: "", scales: false, food: "none" }] },
        { name: "On top", ingredients: [{ id: "i3", name: "Bread", amount: 4, unit: "slices" }] },
      ],
      stepCategories: [
        { name: "Soup", steps: [{ id: "s1", text: "Fry the onions.", ingredientRefs: ["i1", "i2"], timer: { seconds: 600, maxSeconds: 900 } }, { id: "s2", text: "Simmer for 20 minutes.", ingredientRefs: [], timer: "off" }] },
        { name: "On top", steps: [{ id: "s3", text: "Bake with the bread.", ingredientRefs: ["i3"] }] },
      ],
      note: "Better the day after.",
      sources: [{ name: "Grandma", url: "" }, { name: "A site", url: "https://example.com/soup" }],
    },
    read: {
      title: "Onion soup",
      description: "From the oven.",
      language: "de",
      categories: ["Dinner", "Quick"],
      difficulty: 2,
      rating: 4,
      prepTime: 900,
      cookingTime: 2700,
      amountsTo: { amount: 4, unit: "bowls" },
      ingredientCategories: [
        { name: "Soup", ingredients: [{ id: "i1", name: "Onion", amount: 1.5, unit: "kg", scales: true, info: "sliced", food: "onion" }, { id: "i2", name: "Salt", amount: 0, unit: "", scales: false, food: "none" }] },
        { name: "On top", ingredients: [{ id: "i3", name: "Bread", amount: 4, unit: "slices" }] },
      ],
      stepCategories: [
        { name: "Soup", steps: [{ id: "s1", text: "Fry the onions.", ingredientRefs: ["i1", "i2"], timer: { seconds: 600, maxSeconds: 900 } }, { id: "s2", text: "Simmer for 20 minutes.", ingredientRefs: [], timer: "off" }] },
        { name: "On top", steps: [{ id: "s3", text: "Bake with the bread.", ingredientRefs: ["i3"] }] },
      ],
      note: "Better the day after.",
      sources: [{ name: "Grandma", url: "" }, { name: "A site", url: "https://example.com/soup" }],
    },
  },
  {
    name: "a recipe that leaves out all it can",
    json: { title: "Toast", ingredientCategories: [{ ingredients: [{ id: "i1", name: "Bread" }] }], stepCategories: [{ steps: [{ id: "s1", text: "Toast it." }] }] },
    read: {
      title: "Toast",
      description: "",
      language: undefined,
      categories: [],
      difficulty: 0,
      rating: null,
      prepTime: 0,
      cookingTime: 0,
      amountsTo: { amount: 0, unit: "" },
      ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Bread", amount: 0, unit: "" }] }],
      stepCategories: [{ name: "", steps: [{ id: "s1", text: "Toast it.", ingredientRefs: [] }] }],
      note: "",
      sources: [],
    },
  },
  {
    name: "what an AI makes of the format: other words, null for none, numbers out of range, values and fields there are not",
    json: {
      title: " Rice ",
      servings: 4,
      language: "German, I think",
      categories: [{ label: "Side" }],
      difficulty: 9,
      rating: 0,
      prepTime: 90.6,
      cookingTime: -5,
      amountsTo: { amount: 2 },
      ingredientCategories: [{ ingredients: [
        { id: "i1", name: "Rice", amount: 200, unit: "g", description: " rinsed ", food: "Not an id" },
        { id: "i2", name: "Water", info: " ", description: "cold", note: "from the tap" },
        { id: "i3", name: "Salt", info: null, food: null },
      ] }],
      stepCategories: [{ steps: [{ id: "s1", text: "Boil.", timer: null }, { id: "s2", text: "Rest.", timer: { seconds: 0 } }] }],
      sources: [{ url: "https://example.com/rice" }],
    },
    read: {
      title: "Rice",
      description: "",
      language: undefined,
      categories: ["Side"],
      difficulty: 5,
      rating: null,
      prepTime: 91,
      cookingTime: 0,
      amountsTo: { amount: 2, unit: "" },
      ingredientCategories: [{ name: "", ingredients: [
        { id: "i1", name: "Rice", amount: 200, unit: "g", info: "rinsed" },
        { id: "i2", name: "Water", amount: 0, unit: "", info: "cold" },
        { id: "i3", name: "Salt", amount: 0, unit: "" },
      ] }],
      stepCategories: [{ name: "", steps: [{ id: "s1", text: "Boil.", ingredientRefs: [] }, { id: "s2", text: "Rest.", ingredientRefs: [] }] }],
      note: "",
      sources: [{ name: "", url: "https://example.com/rice" }],
    },
  },
];
