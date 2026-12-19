import { copyText } from "../clipboard";
import { getExampleRecipeJson } from "./exampleRecipe";

/** Prompt the user pastes into an AI chat together with a recipe link, text or photo. */
export const getAiInstructions = (): string => `Convert the recipe I send you into JSON for my recipe app.

Rules:
- Answer with the JSON only, no explanation.
- Use exactly the structure of the example below.
- Times (prepTime, cookingTime) are in seconds.
- difficulty is 1 (very easy) to 5 (very hard). Leave rating at 0.
- Give every ingredient a unique id and reference those ids in each step's ingredientRefs.
- Set scales to false for ingredients that should not scale with servings (salt, oil for frying, …).
- Use amount 0 and an empty unit for "to taste" ingredients.
- Put details about an ingredient (e.g. "finely chopped", "at room temperature") into its info, not into the name. Leave info out when there is none.
- Group ingredients and steps in categories when the recipe has parts (e.g. dough, filling).
- Put the page(s) the recipe came from into sources (name = site or author, url = the link). Use an empty array if unknown.
- Write in the language of the original recipe.

Example:
${getExampleRecipeJson()}`;

/** Copies the instructions and tells the person how it went. */
export const copyAiInstructions = (messages: { success: string; failure: string }): Promise<boolean> => copyText(getAiInstructions(), messages);
