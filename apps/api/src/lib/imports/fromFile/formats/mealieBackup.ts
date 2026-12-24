import type { JsonObject } from "../../../json";
import type { ImportBundle } from "../bundle";
import type { ImportFile } from "../importFile";
import { createGiveWay } from "../../../jobs/giveWay";
import { isObject, objects, text } from "../../../json";
import { emptyBundle } from "../bundle";
import { addMealieRecipe } from "./mealieRecipe";

/** SQLite backups write ids without dashes, Postgres ones with; picture folders always use the dashed form */
export const plainId = (value: unknown) => text(value).replaceAll("-", "").toLowerCase();

function dashedId(value: unknown): string {
  const id = plainId(value);
  return /^[0-9a-f]{32}$/.test(id) ? `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}` : text(value);
}

function grouped(rows: JsonObject[], key: string): Map<string, JsonObject[]> {
  const groups = new Map<string, JsonObject[]>();
  for (const row of rows) {
    const id = plainId(row[key]);
    const group = groups.get(id);
    if (group) {
      group.push(row);
    } else {
      groups.set(id, [row]);
    }
  }
  return groups;
}

const byId = (rows: JsonObject[]) => new Map(rows.map((row) => [plainId(row.id), row]));
const byPosition = (a: JsonObject, b: JsonObject) => (Number(a.position) || 0) - (Number(b.position) || 0);

/**
 * A Mealie admin backup: `database.json` holds every table as rows (`{ table: [row, ...] }`), which are joined back
 * into Mealie's recipe JSON and read like an exported recipe. Only the recipe tables are used: the `users` table
 * (with password hashes) and everything else is never looked at or kept.
 */
export async function mealieBackupRecipes(file: ImportFile, databaseEntry: string): Promise<ImportBundle> {
  const zip = file.zip!;
  const data = await file.entryJson(databaseEntry);
  const tables = isObject(data) ? data : {};
  const table = (name: string) => objects(tables[name]);
  const prefix = databaseEntry.slice(0, databaseEntry.lastIndexOf("/") + 1);
  const ingredients = grouped(table("recipes_ingredients"), "recipe_id");
  const instructions = grouped(table("recipe_instructions"), "recipe_id");
  const refs = grouped(table("recipe_ingredient_ref_link"), "instruction_id");
  const units = byId(table("ingredient_units"));
  const foods = byId(table("ingredient_foods"));
  const categories = byId(table("categories"));
  const tags = byId(table("tags"));
  const recipeCategories = grouped(table("recipes_to_categories"), "recipe_id");
  const recipeTags = grouped(table("recipes_to_tags"), "recipe_id");
  const notes = grouped(table("notes"), "recipe_id");
  const settings = grouped(table("recipe_settings"), "recipe_id");
  const lastMade = new Map<string, string>();
  for (const row of table("households_to_recipes")) {
    const made = text(row.last_made);
    const id = plainId(row.recipe_id);
    if (made && made > (lastMade.get(id) ?? "")) {
      lastMade.set(id, made);
    }
  }

  const bundle = emptyBundle();
  const giveWay = createGiveWay();
  for (const row of table("recipes")) {
    await giveWay();
    const id = plainId(row.id);
    const recipe: JsonObject = {
      ...row,
      recipe_ingredient: (ingredients.get(id) ?? []).sort(byPosition).map((ingredient) => ({ ...ingredient, unit: units.get(plainId(ingredient.unit_id)) ?? null, food: foods.get(plainId(ingredient.food_id)) ?? null })),
      recipe_instructions: (instructions.get(id) ?? []).sort(byPosition).map((step) => ({ ...step, ingredient_references: (refs.get(plainId(step.id)) ?? []).map((ref) => ({ reference_id: ref.reference_id })) })),
      recipe_category: (recipeCategories.get(id) ?? []).flatMap((link) => categories.get(plainId(link.category_id)) ?? []),
      tags: (recipeTags.get(id) ?? []).flatMap((link) => tags.get(plainId(link.tag_id)) ?? []),
      notes: notes.get(id) ?? [],
      settings: settings.get(id)?.[0] ?? null,
      // Since v2 the last time it was made is kept per household; older backups still have it on the recipe
      last_made: lastMade.get(id) ?? row.last_made,
    };
    const picture = `${prefix}data/recipes/${dashedId(row.id)}/images/original.webp`;
    addMealieRecipe(bundle, recipe, { key: id, cover: zip.has(picture) ? () => zip.read(picture, file.limits.pictureBytes) : null });
  }
  return bundle;
}
