import type { ImportBundle } from "../bundle";
import type { DraftIngredient } from "../recipeDraft";
import { parseUnit } from "@risu/shared/units";
import { parseIngredient } from "../../recipes/import/ingredients";
import { yieldOf } from "../../recipes/import/toRecipeJson";
import { addRecipe } from "../recipeDraft";
import { freeTextSeconds } from "./freeText";

/** Reads one recipe in Mealie's JSON; see mealie.ts for the formats and sources */

type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
export const objects = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);
export const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const nameOf = (value: unknown) => (isObject(value) ? text(value.name) : "");

/** A field in either key style: `recipe_ingredient` or `recipeIngredient` */
export function field(recipe: Json, snake: string): unknown {
  if (recipe[snake] !== undefined) {
    return recipe[snake];
  }
  const camel = snake.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
  return recipe[camel] ?? (snake === "org_url" ? recipe.orgURL : undefined);
}

export function isMealieRecipe(value: unknown): value is Json {
  return isObject(value) && typeof value.slug === "string" && typeof value.name === "string" && Array.isArray(field(value, "recipe_ingredient")) && value["@context"] === undefined;
}

function unitOf(unit: unknown): string {
  if (!isObject(unit)) {
    return "";
  }
  const written = unit.use_abbreviation === true || unit.useAbbreviation === true ? text(unit.abbreviation) || text(unit.name) : text(unit.name) || text(unit.abbreviation);
  return parseUnit(written) ?? written;
}

function ingredientOf(row: Json, noAmounts: boolean): DraftIngredient {
  const note = text(row.note);
  const food = nameOf(row.food);
  const quantity = noAmounts || row.disable_amount === true || row.disableAmount === true ? 0 : Number(row.quantity) || 0;
  const id = field(row, "reference_id");
  if (food) {
    return { id, name: food, amount: quantity, unit: unitOf(row.unit), info: note };
  }
  const whole = note || text(row.display) || text(field(row, "original_text"));
  if (quantity > 0 && !/^\d/.test(whole)) {
    return { id, name: whole, amount: quantity, unit: unitOf(row.unit) };
  }
  // A line Mealie never parsed: the whole text is the note
  const parsed = parseIngredient(whole);
  return { id, name: parsed.name, amount: parsed.amount, unit: parsed.unit, info: parsed.info };
}

/** Seconds of a time: the seconds field of v3.29+, else the free text of older versions */
function secondsOf(recipe: Json, name: string): number {
  const seconds = Number(field(recipe, `${name}_seconds`));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : freeTextSeconds(field(recipe, name));
}

function amountsOf(recipe: Json): { amount: number; unit: string } {
  const servings = Number(field(recipe, "recipe_servings")) || 0;
  if (servings > 0) {
    return { amount: servings, unit: "servings" };
  }
  const quantity = Number(field(recipe, "recipe_yield_quantity")) || 0;
  const yieldText = text(field(recipe, "recipe_yield"));
  return quantity > 0 ? { amount: quantity, unit: yieldText || "servings" } : yieldOf(yieldText);
}

/** Adds one recipe in Mealie's JSON (from a zip, or rebuilt from a backup's tables) */
export function addMealieRecipe(bundle: ImportBundle, recipe: Json, options: { key: string; cover: (() => Promise<Uint8Array>) | null }): void {
  const settings = field(recipe, "settings");
  const noAmounts = isObject(settings) && (settings.disable_amount === true || settings.disableAmount === true);
  const ingredientCategories: { name: string; ingredients: DraftIngredient[] }[] = [{ name: "", ingredients: [] }];
  for (const row of objects(field(recipe, "recipe_ingredient"))) {
    if (text(row.title)) {
      ingredientCategories.push({ name: text(row.title), ingredients: [] });
    }
    ingredientCategories.at(-1)!.ingredients.push(ingredientOf(row, noAmounts));
  }
  const stepCategories: { name: string; steps: { id: unknown; text: string; ingredientRefs: unknown[]; timer?: { seconds: number } }[] }[] = [{ name: "", steps: [] }];
  for (const step of objects(field(recipe, "recipe_instructions"))) {
    if (text(step.title)) {
      stepCategories.push({ name: text(step.title), steps: [] });
    }
    const summary = text(step.summary);
    const duration = Number(field(step, "duration_seconds")) || 0;
    stepCategories.at(-1)!.steps.push({
      id: step.id,
      text: summary ? `${summary}\n${text(step.text)}` : text(step.text),
      ingredientRefs: objects(field(step, "ingredient_references")).map((ref) => field(ref, "reference_id")),
      ...(duration > 0 && duration <= 86_400 ? { timer: { seconds: Math.round(duration) } } : {}),
    });
  }
  const prep = secondsOf(recipe, "prep_time");
  const perform = secondsOf(recipe, "perform_time") || secondsOf(recipe, "cook_time");
  const total = secondsOf(recipe, "total_time");
  const url = text(field(recipe, "org_url"));
  const added = addRecipe(bundle, {
    title: recipe.name,
    description: recipe.description,
    prepTime: prep,
    cookingTime: perform || (total > prep ? total - prep : 0),
    amountsTo: amountsOf(recipe),
    ingredientCategories,
    stepCategories,
    note: objects(recipe.notes).map((note) => [text(note.title), text(note.text)].filter(Boolean).join("\n")).filter(Boolean).join("\n\n"),
    sources: URL.canParse(url) ? [{ name: new URL(url).hostname.replace(/^www\./, ""), url }] : [],
  }, {
    key: options.key,
    categories: objects(field(recipe, "recipe_category")).map(nameOf),
    tags: objects(recipe.tags).map(nameOf),
    rating: recipe.rating,
    createdAt: field(recipe, "created_at") ?? field(recipe, "date_added"),
    cover: options.cover,
  });
  // The key the bundle gave the recipe, which differs from the one asked for when that was taken already
  const lastMade = new Date(text(field(recipe, "last_made")));
  if (added && !Number.isNaN(lastMade.getTime()) && lastMade.getTime() <= Date.now()) {
    bundle.cooked.push({ recipeKey: added.key, cookedAt: lastMade });
  }
}
