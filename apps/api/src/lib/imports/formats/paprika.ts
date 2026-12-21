import type { ImportFile } from "../importFile";
import type { ImportFormatModule } from "./importFormat";
import { Buffer } from "node:buffer";
import { gunzipSync } from "node:zlib";
import { yieldOf } from "../../recipes/import/toRecipeJson";
import { emptyBundle, warn } from "../bundle";
import { decodeText, parseJson } from "../importFile";
import { addRecipe } from "../recipeDraft";
import { freeTextSeconds, ingredientGroups, isJunkEntry, stepGroups } from "./freeText";

/*
 * Paprika Recipe Manager's export (`.paprikarecipes`): a zip of `<name>.paprikarecipe` entries, each a gzipped JSON
 * object; a single `.paprikarecipe` is one such entry on its own. Ingredients and directions are plain text, an
 * ingredient line ending in a colon is a heading, times are free text ("1 hr 20 min"), the photo is base64.
 * Sources: paprikaapp.com/help/v4/mac/editingrecipes/ (headings end with a colon), and the importers of Tandoor
 * (cookbook/integration/paprika.py) and Mealie (mealie/services/migrations/paprika.py, with its sample export in
 * tests/data/migrations/paprika.zip). Entry names may repeat and may sit in a folder (a zip made again on a Mac).
 * Dropped: nutritional info, the photo's address (never fetched) and Paprika's own ids and hashes.
 */

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const isGzip = (bytes: Uint8Array) => bytes[0] === 0x1F && bytes[1] === 0x8B;

const recipeEntries = (file: ImportFile) => file.zip?.entries.filter((entry) => entry.name.toLowerCase().endsWith(".paprikarecipe") && !isJunkEntry(entry.name)).map((entry) => entry.name) ?? [];

function unpack(bytes: Uint8Array, maxBytes: number): Json | undefined {
  try {
    const json = parseJson(decodeText(new Uint8Array(gunzipSync(bytes, { maxOutputLength: maxBytes }))));
    return isObject(json) ? json : undefined;
  } catch {
    return undefined;
  }
}

/** "Sauce:" is a heading, unless it starts with an amount ("2 cups:") */
const colonHeading = (line: string) => (line.endsWith(":") && !/^\d/.test(line) ? line.slice(0, -1).trim() : /^#{1,6}\s+(\S.*)$/.exec(line)?.[1]?.trim() ?? null);

/** Directions are paragraphs (or lines) that may be numbered "1." */
function directionsOf(text: unknown): string[] {
  if (typeof text !== "string") {
    return [];
  }
  const parts = /\n\s*\n/.test(text) ? text.split(/\n\s*\n/) : text.split("\n");
  return parts.map((part) => part.trim().replace(/^\d+[.)]\s+/, ""));
}

const difficulties: Record<string, number> = { easy: 1, einfach: 1, leicht: 1, medium: 3, mittel: 3, hard: 5, schwer: 5, difficult: 5 };

function photoOf(recipe: Json): Uint8Array {
  const photos = Array.isArray(recipe.photos) ? recipe.photos.filter(isObject) : [];
  const data = photos.find((photo) => typeof photo.data === "string")?.data ?? recipe.photo_data;
  if (typeof data !== "string" || data === "") {
    throw new Error("No photo");
  }
  return new Uint8Array(Buffer.from(data, "base64"));
}

const hasPhoto = (recipe: Json) => typeof recipe.photo_data === "string" || (Array.isArray(recipe.photos) && recipe.photos.some((photo) => isObject(photo) && typeof photo.data === "string"));

export const paprika: ImportFormatModule = {
  id: "paprika",
  detect: async (file) => (file.zip ? recipeEntries(file).length > 0 : file.extension === "paprikarecipe" && isGzip(file.head)),
  read: async (file) => {
    const bundle = emptyBundle();
    const sources = file.zip ? recipeEntries(file).map((name) => ({ name, read: () => file.zip!.read(name, file.limits.documentBytes) })) : [{ name: file.name, read: file.bytes }];
    for (const [index, source] of sources.entries()) {
      const recipe = await source.read().then((bytes) => unpack(bytes, file.limits.documentBytes), () => undefined);
      if (!recipe) {
        warn(bundle, "recipe_unreadable");
        continue;
      }
      const url = typeof recipe.source_url === "string" && URL.canParse(recipe.source_url) ? recipe.source_url : "";
      const sourceName = typeof recipe.source === "string" ? recipe.source : "";
      const prep = freeTextSeconds(recipe.prep_time);
      const cook = freeTextSeconds(recipe.cook_time);
      const total = freeTextSeconds(recipe.total_time);
      addRecipe(bundle, {
        title: recipe.name,
        description: recipe.description,
        difficulty: typeof recipe.difficulty === "string" ? (difficulties[recipe.difficulty.trim().toLowerCase()] ?? 0) : 0,
        prepTime: prep,
        cookingTime: cook || (total > prep ? total - prep : 0),
        amountsTo: yieldOf(recipe.servings),
        ingredientCategories: ingredientGroups(typeof recipe.ingredients === "string" ? recipe.ingredients.split("\n") : [], colonHeading),
        stepCategories: stepGroups(directionsOf(recipe.directions)),
        note: recipe.notes,
        sources: sourceName || url ? [{ name: sourceName, url }] : [],
      }, {
        // Names repeat in Paprika's exports, so the position keeps the keys apart
        key: `${index}`,
        categories: Array.isArray(recipe.categories) ? recipe.categories.filter((name): name is string => typeof name === "string") : [],
        rating: recipe.rating,
        createdAt: recipe.created,
        // Read again when the picture is needed, so the photos of all recipes are not held at once
        cover: hasPhoto(recipe) ? async () => photoOf(unpack(await source.read(), file.limits.documentBytes) ?? {}) : null,
      });
    }
    return bundle;
  },
};
