import type { FoundRecipe } from "./schemaRecipe";
import { parseIsoDuration } from "./durations";
import { parseIngredient } from "./ingredients";
import { follow, isObject } from "./jsonLd";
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

function stepsOf(value: unknown, found: FoundRecipe): { name: string; steps: string[] }[] {
  const groups: { name: string; steps: string[] }[] = [];
  const add = (name: string, texts: string[]) => {
    const last = groups.at(-1);
    if (last && last.name === name) {
      last.steps.push(...texts);
    } else if (texts.length > 0) {
      groups.push({ name, steps: texts });
    }
  };
  const visit = (entry: unknown, section: string, depth: number): void => {
    if (depth > 6) {
      return;
    }
    const item = follow(entry, found.byId);
    if (typeof item === "string") {
      add(section, plainText(item).split("\n"));
    } else if (isObject(item)) {
      const nested = item.itemListElement;
      const isSection = nested !== undefined && !(typeof item.text === "string" && item.text !== "");
      if (isSection) {
        const name = typeof item.name === "string" ? oneLine(item.name) : "";
        asList(nested).forEach((child) => visit(child, name || section, depth + 1));
        return;
      }
      const text = typeof item.text === "string" && item.text.trim() !== "" ? item.text : item.name;
      if (typeof text === "string") {
        add(section, plainText(text).split("\n"));
      }
    }
  };
  asList(follow(value, found.byId)).forEach((entry) => visit(entry, "", 0));
  return groups;
}

/** "4 servings", "Serves 4", 6, ["4", "4 servings"], "12 muffins": the amount and what it is of */
export function yieldOf(value: unknown): { amount: number; unit: string } {
  const parsed = asList(value)
    .map((entry) => {
      const text = typeof entry === "number" ? String(entry) : typeof entry === "string" ? oneLine(entry) : "";
      const body = text.replace(/^(?:makes|serves|yields?|ergibt|f\u00FCr)\s+/i, "");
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
  return { amount: best.amount, unit: clip(best.unit || "servings", 40) };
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
  return [...new Set(ids)].slice(0, 20);
}

/** Turns the schema.org Recipe into the recipe JSON the editor's import takes (see utils/recipeUtils/recipeSchema in the web app) */
export function toRecipeJson(found: FoundRecipe, page: Page, categories: Category[]): ImportedRecipeJson {
  const { node } = found;
  const rawIngredients = asList(node.recipeIngredient ?? node.ingredients).filter((entry): entry is string => typeof entry === "string");
  const ingredients = rawIngredients
    .map(parseIngredient)
    .filter((ingredient) => ingredient.name !== "")
    .slice(0, 300)
    .map((ingredient, index) => ({
      id: `ing-${index + 1}`,
      name: clip(ingredient.name, 200),
      amount: ingredient.amount,
      unit: clip(ingredient.unit, 40),
      ...(ingredient.info ? { info: clip(ingredient.info, 500) } : {}),
    }));

  let stepNumber = 0;
  const stepCategories = stepsOf(node.recipeInstructions, found)
    .slice(0, 50)
    .map((group) => ({
      name: clip(group.name, 100),
      steps: group.steps.slice(0, 300).map((text) => ({ id: `step-${++stepNumber}`, text: clip(text, 5000), ingredientRefs: [] as string[] })),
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
  const host = URL.canParse(page.url) ? new URL(page.url).hostname.replace(/^www\./, "") : "";
  const sourceName = clip(oneLine(siteName ?? "") || host, 200);
  const language = languageOf(found, page);

  return {
    title: clip(title, 200),
    description: clip(description, 5000),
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
    sources: sourceName || page.url ? [{ name: sourceName, url: clip(page.url, 2000) }] : [],
  };
}
