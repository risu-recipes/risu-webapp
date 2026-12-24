import type { JsonObject } from "../../../json";
import type { ImportFile } from "../importFile";
import type { ImportFormatModule } from "./importFormat";
import { Buffer } from "node:buffer";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { isObject, objects, strings, text } from "../../../json";
import { isJunkEntry } from "../../../zip/entryPaths";
import { ZipError } from "../../../zip/zipReader";
import { yieldOf } from "../../parsing/toRecipeJson";
import { emptyBundle, warn } from "../bundle";
import { decodeText, parseJson } from "../importFile";
import { addRecipe } from "../recipeDraft";
import { freeTextSeconds, ingredientGroups, markdownHeading, stepGroups } from "./freeText";

/*
 * Paprika Recipe Manager's export (`.paprikarecipes`): a zip of `<name>.paprikarecipe` entries, each a gzipped JSON
 * object; a single `.paprikarecipe` is one such entry on its own. Ingredients and directions are plain text, an
 * ingredient line ending in a colon is a heading, times are free text ("1 hr 20 min"), the photo is base64.
 * Sources: paprikaapp.com/help/v4/mac/editingrecipes/ (headings end with a colon), and the importers of Tandoor
 * (cookbook/integration/paprika.py) and Mealie (mealie/services/migrations/paprika.py, with its sample export in
 * tests/data/migrations/paprika.zip). Entry names may repeat and may sit in a folder (a zip made again on a Mac).
 * Dropped: nutritional info, the photo's address (never fetched) and Paprika's own ids and hashes.
 */

const isGzip = (bytes: Uint8Array) => bytes[0] === 0x1F && bytes[1] === 0x8B;

const recipeEntries = (file: ImportFile) => file.zip?.entries.filter((entry) => entry.name.toLowerCase().endsWith(".paprikarecipe") && !isJunkEntry(entry.name)).map((entry) => entry.name) ?? [];

const gunzipped = promisify(gunzip);

/** The recipe in a gzipped entry and how many bytes it unpacked to; no recipe when the entry is damaged, too large or not JSON */
async function unpack(bytes: Uint8Array, maxBytes: number): Promise<{ recipe?: JsonObject; size: number }> {
  try {
    const unpacked = await gunzipped(bytes, { maxOutputLength: maxBytes });
    const json = parseJson(decodeText(new Uint8Array(unpacked)));
    return { recipe: isObject(json) ? json : undefined, size: unpacked.byteLength };
  } catch (error) {
    // An entry that was cut off has used all it may
    return { size: (error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE" ? maxBytes : 0 };
  }
}

/** "Sauce:" is a heading, unless it starts with an amount ("2 cups:") */
const colonHeading = (line: string) => (line.endsWith(":") && !/^\d/.test(line) ? line.slice(0, -1).trim() : markdownHeading(line));

/** Directions are paragraphs (or lines) that may be numbered "1." */
function directionsOf(text: unknown): string[] {
  if (typeof text !== "string") {
    return [];
  }
  const parts = /\n\s*\n/.test(text) ? text.split(/\n\s*\n/) : text.split("\n");
  return parts.map((part) => part.trim().replace(/^\d+[.)]\s+/, ""));
}

const difficulties: Record<string, number> = { easy: 1, einfach: 1, leicht: 1, medium: 3, mittel: 3, hard: 5, schwer: 5, difficult: 5 };

function photoOf(recipe: JsonObject): Uint8Array {
  const photos = objects(recipe.photos);
  const data = photos.find((photo) => typeof photo.data === "string")?.data ?? recipe.photo_data;
  if (typeof data !== "string" || data === "") {
    throw new Error("No photo");
  }
  return new Uint8Array(Buffer.from(data, "base64"));
}

const hasPhoto = (recipe: JsonObject) => typeof recipe.photo_data === "string" || objects(recipe.photos).some((photo) => typeof photo.data === "string");

export const paprika: ImportFormatModule = {
  id: "paprika",
  detect: async (file) => (file.zip ? recipeEntries(file).length > 0 : file.extension === "paprikarecipe" && isGzip(file.head)),
  read: async (file) => {
    const bundle = emptyBundle();
    const sources = file.zip ? recipeEntries(file).map((name) => ({ name, read: () => file.zip!.read(name, file.limits.documentBytes) })) : [{ name: file.name, read: file.bytes }];
    for (const [index, source] of sources.entries()) {
      const { recipe, size } = await source.read().then((bytes) => unpack(bytes, file.limits.documentBytes), () => ({ recipe: undefined, size: 0 }));
      // The zip only counted the gzipped size of the entry
      file.limits.budget.bytes -= size;
      if (file.limits.budget.bytes < 0) {
        throw new ZipError("too_large", "The recipes unpack to more than the server allows");
      }
      if (!recipe) {
        warn(bundle, "recipe_unreadable");
        continue;
      }
      const url = typeof recipe.source_url === "string" && URL.canParse(recipe.source_url) ? recipe.source_url : "";
      const sourceName = text(recipe.source);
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
        categories: strings(recipe.categories),
        rating: recipe.rating,
        createdAt: recipe.created,
        // Read again when the picture is needed, so the photos of all recipes are not held at once
        cover: hasPhoto(recipe) ? async () => photoOf((await unpack(await source.read(), file.limits.documentBytes)).recipe ?? {}) : null,
      });
    }
    return bundle;
  },
};
