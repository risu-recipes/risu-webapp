import type { ImportBundle } from "../bundle";
import type { ImportFile } from "../importFile";
import type { DraftIngredient, DraftStep } from "../recipeDraft";
import type { ImportFormatModule } from "./importFormat";
import { openZip } from "../../zip/zipReader";
import { emptyBundle, warn } from "../bundle";
import { decodeText, parseJson } from "../importFile";
import { addRecipe, minutes } from "../recipeDraft";
import { isJunkEntry } from "./freeText";

/*
 * Tandoor Recipes' export (type "Default"): `export_<date>.zip` holds one zip per recipe (`<id>.zip`), each with
 * `recipe.json` and the picture as `image.<ext>`. Ingredients belong to steps; a header row has `is_header` and its
 * text in `note`; times are minutes.
 * Sources: github.com/TandoorRecipes/recipes cookbook/integration/default.py (layout), cookbook/serializer.py
 * (RecipeExportSerializer: the fields of recipe.json), vue3/src/components/display/IngredientsTableRow.vue (headers).
 * Dropped: nutrition, the food's plural and shopping settings. Keywords become categories only where this server has
 * one of that name.
 */

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const objects = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);
const nameOf = (value: unknown) => (isObject(value) && typeof value.name === "string" ? value.name : "");
const byOrder = (a: Json, b: Json) => (Number(a.order) || 0) - (Number(b.order) || 0);

const innerZips = (file: ImportFile) => file.zip?.entries.filter((entry) => entry.name.toLowerCase().endsWith(".zip") && !isJunkEntry(entry.name)) ?? [];

/** The recipe.json and picture name of one inner zip; the inner zip is opened again when its picture is read */
async function readInner(file: ImportFile, name: string): Promise<{ recipe: unknown; image: string | null; budget: { entries: number; bytes: number } }> {
  const inner = await openZip(await file.zip!.read(name, file.limits.nestedZipBytes), file.limits.budget);
  try {
    const recipe = inner.has("recipe.json") ? parseJson(decodeText(await inner.read("recipe.json", file.limits.documentBytes))) : undefined;
    const image = inner.entries.find((entry) => /^image\.[a-z0-9]+$/i.test(entry.name))?.name ?? null;
    // Folders count against the budget as well, so `entries` (files only) would be too little to open it again
    return { recipe, image, budget: { ...inner.spent } };
  } finally {
    inner.close();
  }
}

function ingredientOf(row: Json): DraftIngredient {
  const note = typeof row.note === "string" ? row.note : "";
  const food = nameOf(row.food);
  return { name: food || note, amount: row.no_amount === true ? 0 : row.amount, unit: nameOf(row.unit), info: food ? note : "" };
}

function addTandoorRecipe(bundle: ImportBundle, recipe: Json, key: string, cover: (() => Promise<Uint8Array>) | null): void {
  const steps = objects(recipe.steps).sort(byOrder);
  const withIngredients = steps.filter((step) => objects(step.ingredients).some((row) => row.is_header !== true));
  const ingredientCategories: { name: string; ingredients: DraftIngredient[] }[] = [];
  const stepCategories: { name: string; steps: DraftStep[] }[] = [{ name: "", steps: [] }];
  let counter = 0;
  for (const step of steps) {
    const stepName = typeof step.name === "string" ? step.name.trim() : "";
    // Several steps with ingredients each: their ingredients are grouped under the step's name, as Tandoor shows them
    ingredientCategories.push({ name: withIngredients.length > 1 ? stepName : "", ingredients: [] });
    const refs: string[] = [];
    for (const row of objects(step.ingredients).sort(byOrder)) {
      if (row.is_header === true) {
        ingredientCategories.push({ name: typeof row.note === "string" ? row.note : "", ingredients: [] });
        continue;
      }
      const ingredient = { ...ingredientOf(row), id: `ing-${++counter}` };
      refs.push(ingredient.id);
      ingredientCategories.at(-1)!.ingredients.push(ingredient);
    }
    if (step.show_as_header === true && stepName && stepCategories.at(-1)!.name !== stepName) {
      stepCategories.push({ name: stepName, steps: [] });
    }
    const time = minutes(step.time);
    stepCategories.at(-1)!.steps.push({ text: step.instruction, ingredientRefs: refs, ...(time > 0 && time <= 86_400 ? { timer: { seconds: time } } : {}) });
  }
  const servings = Number(recipe.servings) || 0;
  const url = typeof recipe.source_url === "string" && URL.canParse(recipe.source_url) ? recipe.source_url : "";
  addRecipe(bundle, {
    title: recipe.name,
    description: recipe.description,
    prepTime: minutes(recipe.working_time),
    cookingTime: minutes(recipe.waiting_time),
    amountsTo: { amount: servings, unit: servings > 0 ? (typeof recipe.servings_text === "string" && recipe.servings_text.trim()) || "servings" : "" },
    ingredientCategories: ingredientCategories.filter((group) => group.ingredients.length > 0),
    stepCategories,
    sources: url ? [{ name: new URL(url).hostname.replace(/^www\./, ""), url }] : [],
  }, { key, tags: objects(recipe.keywords).map(nameOf), cover });
}

export const tandoor: ImportFormatModule = {
  id: "tandoor",
  detect: async (file) => {
    const inner = innerZips(file);
    if (inner.length === 0 || inner.length < file.zip!.entries.filter((entry) => !isJunkEntry(entry.name)).length) {
      return false;
    }
    const { recipe } = await readInner(file, inner[0]!.name).catch(() => ({ recipe: undefined }));
    return isObject(recipe) && typeof recipe.name === "string" && Array.isArray(recipe.steps);
  },
  read: async (file) => {
    const bundle = emptyBundle();
    for (const { name } of innerZips(file)) {
      const inner = await readInner(file, name).catch(() => null);
      if (!inner || !isObject(inner.recipe)) {
        warn(bundle, "recipe_unreadable");
        continue;
      }
      const { image, budget } = inner;
      const cover = image
        ? async () => {
          const zip = await openZip(await file.zip!.read(name, file.limits.nestedZipBytes), { ...budget });
          try {
            return await zip.read(image, file.limits.pictureBytes);
          } finally {
            zip.close();
          }
        }
        : null;
      addTandoorRecipe(bundle, inner.recipe, name, cover);
    }
    return bundle;
  },
};
