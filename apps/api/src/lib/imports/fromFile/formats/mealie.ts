import type { ImportFile } from "../importFile";
import type { ImportFormatModule } from "./importFormat";
import { isObject } from "../../../json";
import { baseName, folderOf, isJunkEntry } from "../../../zip/entryPaths";
import { emptyBundle, warn } from "../bundle";
import { mealieBackupRecipes } from "./mealieBackup";
import { addMealieRecipe, isMealieRecipe } from "./mealieRecipe";

/* Mealie v2/v3: single recipe zip, bulk export or admin backup. JSON is snake_case or camelCase, times free text
   or `*_time_seconds` (v3.29+). Until v3.0 `disable_amount` means the quantity is not real. Sources:
   github.com/mealie-recipes/mealie */

/** The backup's `database.json`, at the top or one folder down (a zip made again on a Mac) */
export function backupDatabaseEntry(file: ImportFile): string | undefined {
  return file.zip?.entries.find((entry) => baseName(entry.name) === "database.json" && entry.name.split("/").length <= 2 && !isJunkEntry(entry.name))?.name;
}

const recipeJsonEntries = (file: ImportFile) => file.zip?.entries.filter((entry) => entry.name.endsWith(".json") && !isJunkEntry(entry.name) && (entry.name.split("/").length === 1 || /^recipes\/[^/]+\/[^/]+\.json$/.test(entry.name))).map((entry) => entry.name) ?? [];

/** `original.webp` (single) or `images/original.webp` (bulk) */
function pictureFinder(file: ImportFile): (entry: string) => string | null {
  const zip = file.zip!;
  const atTop = zip.has("original.webp") ? "original.webp" : (zip.entries.find((entry) => !entry.name.includes("/") && entry.name.endsWith(".webp"))?.name ?? null);
  return (entry) => {
    const folder = folderOf(entry);
    const inFolder = `${folder}images/original.webp`;
    return folder === "" ? atTop : zip.has(inFolder) ? inFolder : null;
  };
}

export const mealie: ImportFormatModule = {
  id: "mealie",
  detect: async (file) => {
    const database = backupDatabaseEntry(file);
    if (database) {
      const data = await file.entryJson(database);
      return isObject(data) && Array.isArray(data.recipes) && Array.isArray(data.recipes_ingredients);
    }
    const first = recipeJsonEntries(file)[0];
    return first !== undefined && isMealieRecipe(await file.entryJson(first));
  },
  read: async (file) => {
    const zip = file.zip!;
    const database = backupDatabaseEntry(file);
    if (database) {
      return mealieBackupRecipes(file, database);
    }
    const bundle = emptyBundle();
    const pictureOf = pictureFinder(file);
    for (const entry of recipeJsonEntries(file)) {
      const recipe = await file.entryJson(entry);
      if (!isMealieRecipe(recipe)) {
        warn(bundle, "recipe_unreadable");
        continue;
      }
      const picture = pictureOf(entry);
      addMealieRecipe(bundle, recipe, { key: entry, cover: picture ? () => zip.read(picture, file.limits.pictureBytes) : null });
    }
    return bundle;
  },
};
