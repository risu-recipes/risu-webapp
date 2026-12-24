import type { FoundRecipe } from "./schemaRecipe";
import { recipeLimits } from "@risu/shared/recipe";
import { isObject } from "../../json";
import { parseIsoDuration } from "./durations";
import { parseIngredient } from "./ingredients";
import { readInstructions } from "./instructions";
import { follow } from "./jsonLd";
import { siteOf } from "./sourceLink";
import { oneLine, plainText } from "./text";

export interface ImportedRecipeJson {
  title: string;
  description: string;
  language?: string;
  categoryIds: string[];
  difficulty: number;
  rating: number;
  prepTime: number;
  cookingTime: number;
  ingredientCategories: { name: string; ingredients: { id: string; name: string; amount: number; unit: string; info?: string }[] }[];
  amountsTo: { amount: number; unit: string };
  stepCategories: { name: string; steps: { id: string; text: string; ingredientRefs: string[] }[] }[];
  note: string;
  sources: { name: string; url: string }[];
}

export interface Page {
  url: string;
  htmlLang?: string;
  siteName?: string;
}

export interface Category {
  id: string;
  name: string;
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}\u2026` : text);
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);

/** "4 servings", "Serves 4", 6, ["4", "4 servings"], "12 muffins": the amount and what it is of */
export function yieldOf(value: unknown): { amount: number; unit: string } {
  const parsed = asList(value)
    .map((entry) => {
      const text = typeof entry === "number" ? String(entry) : typeof entry === "string" ? oneLine(entry) : "";
      // Clipped, as the expressions below slow down on long runs of brackets and spaces
      const body = text.slice(0, 200).replace(/^(?:makes|serves|yields?|ergibt|f\u00FCr)\s+/i, "");
      const match = /^\d+(?:[.,]\d+)?/.exec(body);
      if (!match) {
        return undefined;
      }
      const amount = Number(match[0].replace(",", "."));
      const unit = body
        .slice(match[0].length)
        .replace(/^\s*(?:[-\u2013]|to|bis)\s*\d+(?:[.,]\d+)?/i, "")
        .replace(/^[\s(:]+|[\s)]+$/g, "");
      return amount > 0 ? { amount, unit } : undefined;
    })
    .filter((entry) => entry !== undefined);
  const best = parsed.find((entry) => entry.unit !== "") ?? parsed[0];
  if (!best) {
    return { amount: 0, unit: "" };
  }
  return { amount: best.amount, unit: clip(best.unit || "servings", recipeLimits.unit) };
}

/** The address of the first picture, as an absolute URL */
export function imageUrlOf(found: FoundRecipe, pageUrl: string): string | undefined {
  const candidates = asList(follow(found.node.image, found.byId)).map((entry) => follow(entry, found.byId));
  for (const candidate of candidates) {
    const raw = typeof candidate === "string" ? candidate : isObject(candidate) ? (candidate.url ?? candidate.contentUrl) : undefined;
    if (typeof raw === "string" && raw.trim() !== "") {
      try {
        return new URL(raw.trim(), pageUrl).href;
      } catch {
        // Not an address: try the next picture
      }
    }
  }
  return undefined;
}

function languageOf(found: FoundRecipe, page: Page): string | undefined {
  const raw = [found.node.inLanguage, isObject(found.node.inLanguage) ? found.node.inLanguage.name : undefined, page.htmlLang].find((entry) => typeof entry === "string" && entry.trim() !== "");
  const primary = typeof raw === "string" ? /^[a-z]{2,3}/i.exec(raw.trim())?.[0]?.toLowerCase() : undefined;
  return primary;
}

/** The names in `recipeCategory` ("Dinner", "Soup, Starter"), as written */
export function categoryNamesOf(found: FoundRecipe): string[] {
  const names = asList(found.node.recipeCategory).flatMap((entry) => (typeof entry === "string" ? oneLine(entry).split(/[,;]/) : []));
  return [...new Set(names.map((name) => name.trim()).filter((name) => name !== ""))];
}

function categoryIdsOf(found: FoundRecipe, categories: Category[]): string[] {
  const names = categoryNamesOf(found);
  const ids = names.map((name) => name.toLowerCase()).flatMap((name) => categories.filter((category) => category.name.trim().toLowerCase() === name).map((category) => category.id));
  return [...new Set(ids)].slice(0, recipeLimits.categories);
}

/** Turns the schema.org Recipe into the recipe JSON the editor's import takes (see utils/recipeUtils/recipeSchema in the web app) */
export function toRecipeJson(found: FoundRecipe, page: Page, categories: Category[]): ImportedRecipeJson {
  const { node } = found;
  const rawIngredients = asList(node.recipeIngredient ?? node.ingredients).filter((entry): entry is string => typeof entry === "string" && entry.trim() !== "");
  const ingredients = rawIngredients
    .slice(0, recipeLimits.ingredientsPerGroup)
    .map(parseIngredient)
    .filter((ingredient) => ingredient.name !== "")
    .map((ingredient, index) => ({
      id: `ing-${index + 1}`,
      name: clip(ingredient.name, recipeLimits.ingredientName),
      amount: ingredient.amount,
      unit: clip(ingredient.unit, recipeLimits.unit),
      ...(ingredient.info ? { info: clip(ingredient.info, recipeLimits.ingredientInfo) } : {}),
    }));

  let stepNumber = 0;
  const stepCategories = readInstructions(node.recipeInstructions, found.byId).map((group) => ({
    name: clip(group.name, recipeLimits.groupName),
    steps: group.steps.map((text) => ({ id: `step-${++stepNumber}`, text: clip(text, recipeLimits.stepText), ingredientRefs: [] as string[] })),
  }));

  const prepTime = parseIsoDuration(node.prepTime);
  const cookTime = parseIsoDuration(node.cookTime) ?? parseIsoDuration(node.performTime);
  const totalTime = parseIsoDuration(node.totalTime);
  const cookingTime = cookTime ?? (totalTime ? Math.max(0, totalTime - (prepTime ?? 0)) : 0);

  const title = typeof node.name === "string" ? oneLine(node.name) : "";
  const description = typeof node.description === "string" ? plainText(node.description) : "";
  const publisher = follow(node.publisher, found.byId);
  const siteName = page.siteName ?? found.siteName ?? (isObject(publisher) && typeof publisher.name === "string" ? publisher.name : undefined);
  // A recipe from a file may have no address of its own
  const sourceName = clip(oneLine(siteName ?? "") || siteOf(page.url), recipeLimits.sourceName);
  const language = languageOf(found, page);

  return {
    title: clip(title, recipeLimits.title),
    description: clip(description, recipeLimits.description),
    ...(language ? { language } : {}),
    categoryIds: categoryIdsOf(found, categories),
    difficulty: 0,
    rating: 0,
    prepTime: prepTime ?? 0,
    cookingTime,
    ingredientCategories: ingredients.length > 0 ? [{ name: "", ingredients }] : [],
    amountsTo: yieldOf(node.recipeYield),
    stepCategories,
    note: "",
    sources: sourceName || page.url ? [{ name: sourceName, url: clip(page.url, recipeLimits.sourceUrl) }] : [],
  };
}
