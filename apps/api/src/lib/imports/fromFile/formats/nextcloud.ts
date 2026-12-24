import type { ImportFile } from "../importFile";
import type { ImportFormatModule } from "./importFormat";
import { isObject, strings } from "../../../json";
import { baseName, folderOf, isJunkEntry } from "../../../zip/entryPaths";
import { parseIsoDuration } from "../../parsing/durations";
import { sourcesOfLink } from "../../parsing/sourceLink";
import { oneLine, plainText } from "../../parsing/text";
import { yieldOf } from "../../parsing/toRecipeJson";
import { emptyBundle, warn } from "../bundle";
import { addRecipe } from "../recipeDraft";
import { ingredientGroups, markdownHeading, stepGroups } from "./freeText";

/*
 * Nextcloud Cookbook keeps each recipe as a folder in the user's files: `recipe.json` (schema.org Recipe) and the
 * picture as `full.jpg` (plus `thumb.jpg`, `thumb16.jpg`). Downloading the recipe folder from Nextcloud Files gives a
 * zip of those folders; the root folder's name is translated and can be chosen, so recipes are found at any depth.
 * Sources: github.com/nextcloud/cookbook lib/Helper/ImageService/ImageSize.php (file names), lib/Helper/Filter/JSON/*
 * (how recipe.json is stored: ISO durations, keywords as a comma list, instructions as strings), and
 * src/components/RecipeView/RecipeIngredient.vue ("## " starts an ingredient heading).
 * Dropped: keywords, tools, nutrition and the `image` address (a link to the original site, never fetched).
 */

const lines = (value: unknown): string[] => (Array.isArray(value) ? value : typeof value === "string" ? value.split("\n") : []).flatMap((entry) => (typeof entry === "string" ? [entry] : isObject(entry) && typeof (entry.text ?? entry.name) === "string" ? [String(entry.text ?? entry.name)] : []));

const recipeEntries = (file: ImportFile) => file.zip?.entries.filter((entry) => baseName(entry.name) === "recipe.json" && !isJunkEntry(entry.name)).map((entry) => entry.name) ?? [];

const isCookbookRecipe = (value: unknown) => isObject(value) && typeof value.name === "string" && (Array.isArray(value.recipeIngredient) || Array.isArray(value.recipeInstructions));

export const nextcloud: ImportFormatModule = {
  id: "nextcloud",
  detect: async (file) => {
    const first = recipeEntries(file)[0];
    return first !== undefined && isCookbookRecipe(await file.entryJson(first));
  },
  read: async (file) => {
    const zip = file.zip!;
    const bundle = emptyBundle();
    for (const entry of recipeEntries(file)) {
      const recipe = await file.entryJson(entry);
      if (!isCookbookRecipe(recipe) || !isObject(recipe)) {
        warn(bundle, "recipe_unreadable");
        continue;
      }
      const prep = parseIsoDuration(recipe.prepTime) ?? 0;
      const cook = parseIsoDuration(recipe.cookTime);
      const total = parseIsoDuration(recipe.totalTime);
      const picture = `${folderOf(entry)}full.jpg`;
      addRecipe(bundle, {
        title: typeof recipe.name === "string" ? oneLine(recipe.name) : "",
        description: typeof recipe.description === "string" ? plainText(recipe.description) : "",
        language: typeof recipe.inLanguage === "string" ? /^[a-z]{2,3}/i.exec(recipe.inLanguage)?.[0]?.toLowerCase() : undefined,
        prepTime: prep,
        cookingTime: cook ?? (total ? Math.max(0, total - prep) : 0),
        amountsTo: yieldOf(recipe.recipeYield),
        ingredientCategories: ingredientGroups(lines(recipe.recipeIngredient), markdownHeading),
        stepCategories: stepGroups(lines(recipe.recipeInstructions), markdownHeading),
        sources: sourcesOfLink(recipe.url),
      }, {
        key: entry,
        categories: typeof recipe.recipeCategory === "string" ? [recipe.recipeCategory] : strings(recipe.recipeCategory),
        createdAt: recipe.dateCreated,
        cover: zip.has(picture) ? () => zip.read(picture, file.limits.pictureBytes) : null,
      });
    }
    return bundle;
  },
};
