import type { PicturePosition } from "@risu/shared/image";
import type { JsonObject } from "../../json";
import type { BundleRecipe, ImportBundle, PictureSource, RecipeFields } from "./bundle";
import { ingredientFoodSchema, itemIdPattern, languageSchema, recipeInputSchema, recipeLimits } from "@risu/shared/recipe";
import { stepTimerSchema } from "@risu/shared/stepTimer";
import { isObject, objects } from "../../json";
import { BundleTooLargeError, warn } from "./bundle";

/**
 * A recipe as a format module reads it: loosely typed, any field may be missing or too long. The lists may also be
 * of the wrong shape when a format passes the file's object on as it is; `finishRecipe` checks them.
 */
export interface RecipeDraft {
  title: unknown;
  description?: unknown;
  language?: unknown;
  difficulty?: unknown;
  /** Seconds */
  prepTime?: unknown;
  /** Seconds */
  cookingTime?: unknown;
  amountsTo?: { amount?: unknown; unit?: unknown } | null;
  ingredientCategories?: { name?: unknown; ingredients: DraftIngredient[] }[];
  stepCategories?: { name?: unknown; steps: DraftStep[] }[];
  note?: unknown;
  sources?: { name?: unknown; url?: unknown }[];
}

export interface DraftIngredient {
  id?: unknown;
  name: unknown;
  amount?: unknown;
  unit?: unknown;
  scales?: unknown;
  info?: unknown;
  /** A food id or "none"; ids this server does not know are dropped when the recipe is saved */
  food?: unknown;
}

export interface DraftStep {
  id?: unknown;
  text: unknown;
  ingredientRefs?: unknown;
  timer?: unknown;
}

/** A finished recipe, and what became of the step ids of the file (pictures hang on them) */
export interface FinishedRecipe {
  fields: RecipeFields;
  stepIds: Map<string, string>;
}

const maxSeconds = 30 * 24 * 60 * 60;

function text(value: unknown, max: number): string {
  const raw = typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  const trimmed = raw.replace(/\r\n?/g, "\n").trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1).trimEnd()}\u2026` : trimmed;
}

const line = (value: unknown, max: number) => text(typeof value === "string" ? value.replace(/\s+/g, " ") : value, max);

function number(value: unknown, min: number, max: number): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(",", ".")) : Number.NaN;
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : min;
}

const whole = (value: unknown, min: number, max: number) => Math.round(number(value, min, max));

/** Keeps an id of the file when it is usable and not taken yet, so steps keep their pictures and references */
function idPicker(prefix: string) {
  const used = new Set<string>();
  let counter = 0;
  return (wanted: unknown): string => {
    if (typeof wanted === "string" && itemIdPattern.test(wanted) && !used.has(wanted)) {
      used.add(wanted);
      return wanted;
    }
    let id: string;
    do {
      id = `${prefix}-${++counter}`;
    } while (used.has(id));
    used.add(id);
    return id;
  };
}

/**
 * Turns what a format read into fields the API accepts: text is plain and clipped to the limits, numbers are in
 * range, ids are safe and unique, empty rows are dropped. Null when there is no title or the result still fails.
 */
export function finishRecipe(draft: RecipeDraft): FinishedRecipe | null {
  const title = line(draft.title, recipeLimits.title);
  if (title === "") {
    return null;
  }
  const ingredientId = idPicker("ing");
  const ingredientIds = new Map<string, string>();
  const ingredientCategories = objects(draft.ingredientCategories).slice(0, recipeLimits.groups).map((group) => ({
    name: line(group.name, recipeLimits.groupName),
    ingredients: objects(group.ingredients)
      .map((ingredient) => ({ ingredient, name: line(ingredient.name, recipeLimits.ingredientName) }))
      .filter(({ name }) => name !== "")
      .slice(0, recipeLimits.ingredientsPerGroup)
      .map(({ ingredient, name }) => {
        const id = ingredientId(ingredient.id);
        // A repeated id of the file keeps pointing at its first ingredient
        if (typeof ingredient.id === "string" && !ingredientIds.has(ingredient.id)) {
          ingredientIds.set(ingredient.id, id);
        }
        const info = text(ingredient.info, recipeLimits.ingredientInfo);
        const food = ingredientFoodSchema.safeParse(ingredient.food);
        return {
          id,
          name,
          amount: Math.round(number(ingredient.amount, 0, 1_000_000) * 1000) / 1000,
          unit: line(ingredient.unit, recipeLimits.unit),
          ...(typeof ingredient.scales === "boolean" ? { scales: ingredient.scales } : {}),
          ...(info ? { info } : {}),
          ...(food.success ? { food: food.data } : {}),
        };
      }),
  })).filter((group) => group.ingredients.length > 0);

  const stepId = idPicker("step");
  const stepIds = new Map<string, string>();
  const stepCategories = objects(draft.stepCategories).slice(0, recipeLimits.groups).map((group) => ({
    name: line(group.name, recipeLimits.groupName),
    steps: objects(group.steps)
      .map((step) => ({ step, body: text(step.text, recipeLimits.stepText) }))
      .filter(({ body }) => body !== "")
      .slice(0, recipeLimits.stepsPerGroup)
      .map(({ step, body }) => {
        const id = stepId(step.id);
        if (typeof step.id === "string" && !stepIds.has(step.id)) {
          stepIds.set(step.id, id);
        }
        const refs = Array.isArray(step.ingredientRefs) ? step.ingredientRefs : [];
        const ingredientRefs = [...new Set(refs.flatMap((ref) => (typeof ref === "string" && ingredientIds.has(ref) ? [ingredientIds.get(ref)!] : [])))].slice(0, recipeLimits.ingredientsPerStep);
        const timer = stepTimerSchema.safeParse(step.timer);
        return { id, text: body, ingredientRefs, ...(step.timer !== undefined && timer.success ? { timer: timer.data } : {}) };
      }),
  })).filter((group) => group.steps.length > 0);

  const language = languageSchema.safeParse(draft.language);
  const amountsTo: JsonObject = isObject(draft.amountsTo) ? draft.amountsTo : {};
  const fields: RecipeFields = {
    title,
    description: text(draft.description, recipeLimits.description),
    language: language.success ? language.data : undefined,
    difficulty: whole(draft.difficulty, 0, 5),
    prepTime: whole(draft.prepTime, 0, maxSeconds),
    cookingTime: whole(draft.cookingTime, 0, maxSeconds),
    amountsTo: { amount: Math.round(number(amountsTo.amount, 0, 100_000) * 1000) / 1000, unit: line(amountsTo.unit, recipeLimits.unit) },
    ingredientCategories,
    stepCategories,
    note: text(draft.note, recipeLimits.note),
    sources: objects(draft.sources)
      .map((source) => ({ name: line(source.name, recipeLimits.sourceName), url: line(source.url, recipeLimits.sourceUrl) }))
      .filter((source) => source.name !== "" || source.url !== "")
      .slice(0, recipeLimits.sources),
  };
  // The same check the API applies when the recipe is saved, so what goes on can be saved as it is
  const checked = recipeInputSchema.safeParse({ ...fields, language: fields.language ?? "en" });
  return checked.success ? { fields, stepIds } : null;
}

/** Times given in minutes (Tandoor, Mealie's database) as seconds */
export const minutes = (value: unknown) => whole(value, 0, maxSeconds / 60) * 60;

/** A date of the file, or null when it is missing, unreadable or in the future */
export function dateOf(value: unknown, now = new Date()): Date | null {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }
  // "2012-09-05 13:03:36" (Paprika) and "2021-05-23T17:10:25+0000" (Nextcloud Cookbook) as well as ISO
  const date = new Date(typeof value === "string" ? value.trim().replace(/^(\d{4}-\d{2}-\d{2}) (\d)/, "$1T$2").replace(/([+-]\d{2})(\d{2})$/, "$1:$2") : value);
  return Number.isNaN(date.getTime()) || date.getTime() > now.getTime() ? null : date;
}

/** Stars 1 to 5 from a number of the file (Paprika and Mealie use 0 for none); null for none */
export function starsOf(value: unknown): number | null {
  const stars = typeof value === "number" ? Math.round(value) : typeof value === "string" ? Math.round(Number(value)) : Number.NaN;
  return Number.isFinite(stars) && stars >= 1 ? Math.min(5, stars) : null;
}

export interface RecipeExtras {
  /** The recipe's id in the file; made up from the position when the format has none */
  key?: string;
  categories?: string[];
  /** Tags and keywords of other apps: they become categories only where this server has one of that name */
  tags?: string[];
  labels?: string[];
  rating?: unknown;
  createdAt?: unknown;
  cover?: PictureSource | null;
  coverPosition?: PicturePosition;
  /** By the step id the draft gave */
  stepPictures?: Record<string, PictureSource>;
}

const cleanNames = (names: string[] | undefined, max: number) => [...new Set((names ?? []).map((name) => line(name, max)).filter((name) => name !== ""))].slice(0, recipeLimits.categories);

/** One file: far more than a cookbook, but its preview and its recipes still fit in memory */
export const maxBundleRecipes = 20_000;
const maxBundleCharacters = 256 * 1024 * 1024;

/** `wanted`, or with "-2", "-3" and so on when it is taken already */
function uniqueKey(keys: ImportBundle["tally"]["keys"], wanted: string): string {
  let number = keys.get(wanted);
  if (number === undefined) {
    keys.set(wanted, 1);
    return wanted;
  }
  let key: string;
  do {
    key = `${wanted}-${++number}`;
  } while (keys.has(key));
  keys.set(wanted, number);
  keys.set(key, 1);
  return key;
}

/**
 * Finishes the draft and adds it to the bundle; a draft that cannot become a recipe is counted as unreadable instead.
 * Throws a BundleTooLargeError when the file has more than one import takes.
 */
export function addRecipe(bundle: ImportBundle, draft: RecipeDraft, extras: RecipeExtras = {}): BundleRecipe | null {
  const finished = finishRecipe(draft);
  if (!finished) {
    warn(bundle, "recipe_unreadable");
    return null;
  }
  bundle.tally.characters += JSON.stringify(finished.fields).length;
  if (bundle.recipes.length >= maxBundleRecipes || bundle.tally.characters > maxBundleCharacters) {
    throw new BundleTooLargeError(`The file has more recipes than one import takes (at most ${maxBundleRecipes})`);
  }
  const stepPictures: Record<string, PictureSource> = {};
  for (const [stepId, read] of Object.entries(extras.stepPictures ?? {})) {
    const kept = finished.stepIds.get(stepId);
    if (kept) {
      stepPictures[kept] = read;
    }
  }
  const recipe: BundleRecipe = {
    key: uniqueKey(bundle.tally.keys, extras.key ?? `recipe-${bundle.recipes.length + 1}`),
    fields: finished.fields,
    categories: cleanNames(extras.categories, 100),
    tags: cleanNames(extras.tags, 100),
    labels: cleanNames(extras.labels, 100),
    rating: starsOf(extras.rating),
    createdAt: dateOf(extras.createdAt),
    cover: extras.cover ?? null,
    coverPosition: extras.coverPosition,
    stepPictures,
  };
  bundle.recipes.push(recipe);
  return recipe;
}
