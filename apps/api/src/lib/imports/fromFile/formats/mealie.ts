import type { ImportFile } from "../importFile";
import type { ImportFormatModule } from "./importFormat";
import { isObject } from "../../../json";
import { baseName, folderOf, isJunkEntry } from "../../../zip/entryPaths";
import { emptyBundle, warn } from "../bundle";
import { mealieBackupRecipes } from "./mealieBackup";
import { addMealieRecipe, isMealieRecipe } from "./mealieRecipe";

/*
 * Mealie (v2 and v3) has three exports a person may have:
 * - one recipe from its menu ("Download"): `<slug>.json` and `original.webp` at the top of the zip
 * - Data Management, Recipes, Export: `recipes/<slug>/<slug>.json` and `recipes/<slug>/images/original.webp`
 * - an admin backup: `database.json` (every table) and `data/recipes/<recipe id>/images/original.webp`
 * The recipe JSON of a zip uses snake_case, the API's camelCase; both are read. Times are free text written in the
 * instance's language ("1 hour 30 minutes"), since v3.29 also seconds (`*_time_seconds`). A section title sits on
 * the first ingredient or step of the section. Up to v3.0 `disable_amount` meant the quantity (then 1) is not real.
 * Sources: github.com/mealie-recipes/mealie mealie/routes/recipe/shared_routes.py and exports.py (one recipe),
 * mealie/services/exporter/recipe_exporter.py and _abc_exporter.py (bulk export), mealie/services/backups_v2/
 * backup_v2.py and alchemy_exporter.py (backup), mealie/schema/recipe/recipe.py, recipe_ingredient.py,
 * recipe_step.py (fields), mealie/services/recipe/mealie_export.py (how Mealie recognizes its own JSON).
 * Dropped: nutrition, tools, assets, comments, extras and the settings. Tags become categories only where this
 * server has one of that name.
 */

/** The backup's `database.json`, at the top or one folder down (a zip made again on a Mac) */
export function backupDatabaseEntry(file: ImportFile): string | undefined {
  return file.zip?.entries.find((entry) => baseName(entry.name) === "database.json" && entry.name.split("/").length <= 2 && !isJunkEntry(entry.name))?.name;
}

/** The recipe JSON files of a single-recipe or bulk export */
const recipeJsonEntries = (file: ImportFile) => file.zip?.entries.filter((entry) => entry.name.endsWith(".json") && !isJunkEntry(entry.name) && (entry.name.split("/").length === 1 || /^recipes\/[^/]+\/[^/]+\.json$/.test(entry.name))).map((entry) => entry.name) ?? [];

/** Finds the picture next to a recipe's JSON: `original.webp` of the single-recipe zip, `images/original.webp` of the bulk export */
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
