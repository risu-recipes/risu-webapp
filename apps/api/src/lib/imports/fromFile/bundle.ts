import type { PicturePosition } from "@risu/shared/image";
import type { ImportWarningCode } from "@risu/shared/import";
import type { EntrySourceType, RuleLabelScope } from "@risu/shared/mealPlan";
import type { RecipeInput } from "@risu/shared/recipe";

/** Reads the bytes of one picture of the file; throws when it cannot (the import then counts it as unreadable) */
export type PictureSource = () => Promise<Uint8Array>;

/** A recipe's fields as the API takes them, without what the import decides itself (owner, visibility, categories, rating) */
export type RecipeFields = Omit<RecipeInput, "visibility" | "categoryIds" | "rating" | "language"> & { language: string | undefined };

export interface BundleRecipe {
  /** The recipe's id in the file; collections, history and the plan refer to it */
  key: string;
  fields: RecipeFields;
  /** Category names, matched by name on this server (and created there by an admin) */
  categories: string[];
  /** Tags or keywords of the other app: categories where this server has one of the name, else dropped */
  tags: string[];
  /** Label texts (only the Risu export has labels) */
  labels: string[];
  /** The stars the user gave it, 1 to 5 */
  rating: number | null;
  createdAt: Date | null;
  cover: PictureSource | null;
  /** Which part of the cover shows where it is cropped; only the Risu export has it */
  coverPosition?: PicturePosition;
  /** By the step's id in `fields` */
  stepPictures: Record<string, PictureSource>;
}

export interface BundleCollection {
  name: string;
  description: string;
  /** Keys of recipes in the file, in order */
  recipeKeys: string[];
  /** Its own cover picture; only the Risu export has them */
  cover?: PictureSource | null;
  coverPosition?: PicturePosition;
}

export interface BundleCooked {
  recipeKey: string;
  cookedAt: Date;
}

export interface BundleMealPlan {
  fillDays: number;
  showPastDays: boolean;
  useUpIngredients: boolean;
  /** In their order */
  slots: { key: string; name: string; mealSlot: string | null }[];
  rules: {
    name: string;
    slotKeys: string[];
    weekdays: number[];
    categoryNames: string[];
    labelText: string | null;
    labelScope: RuleLabelScope;
    maxTotalMinutes: number | null;
    maxDifficulty: number | null;
    noRepeatDays: number | null;
    notCookedDays: number | null;
  }[];
  entries: { date: string; slotKey: string; title: string; recipeKey: string | null; servings: number | null; note: string; sourceType: EntrySourceType; ruleName: string | null }[];
}

export interface BundleShoppingItem {
  ingredientId: string | null;
  name: string;
  amount: number | null;
  unit: string;
  scales: boolean;
  checked: boolean;
}

export interface BundleShoppingList {
  recipes: { recipeKey: string | null; recipeTitle: string; amountMultiplier: number; amountsTo: { amount: number; unit: string }; partial: boolean; items: BundleShoppingItem[] }[];
  manual: BundleShoppingItem[];
}

/**
 * What every format module reads its file into. Everything after reading (preview, duplicates, writing, summary)
 * works on this alone, so a new format is one module that fills it.
 */
export interface ImportBundle {
  /** Who made the export and when, when the file says so */
  source: { name: string | null; exportedAt: string | null };
  recipes: BundleRecipe[];
  collections: BundleCollection[];
  cooked: BundleCooked[];
  /** The personal meal plan and shopping list; only the Risu export has them */
  mealPlan: BundleMealPlan | null;
  shoppingList: BundleShoppingList | null;
  /** What the file names but cannot be imported, because it belongs to other people */
  references: { savedRecipes: number; savedCollections: number; otherEntries: number };
  warnings: Partial<Record<ImportWarningCode, number>>;
  /** What `addRecipe` keeps to stay fast and within limits */
  tally: {
    /** The keys given out so far, each with the last number added to it to tell repeats apart */
    keys: Map<string, number>;
    /** The length of all recipes as JSON */
    characters: number;
  };
}

/** What the keys and names of a file stand for on this server; undefined for what it does not have */
export interface BundleLookups {
  /** Undefined for a recipe that is not in the file (someone else's) */
  recipeIdOf: (key: string) => string | undefined;
  categoryIdOf: (name: string) => string | undefined;
  labelIdOf: (text: string) => string | undefined;
}

/** The file holds more than one import takes; the user reads that the file cannot be read */
export class BundleTooLargeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BundleTooLargeError";
  }
}

export function emptyBundle(source: ImportBundle["source"] = { name: null, exportedAt: null }): ImportBundle {
  return { source, recipes: [], collections: [], cooked: [], mealPlan: null, shoppingList: null, references: { savedRecipes: 0, savedCollections: 0, otherEntries: 0 }, warnings: {}, tally: { keys: new Map(), characters: 0 } };
}

export function warn(bundle: Pick<ImportBundle, "warnings">, code: ImportWarningCode, count = 1): void {
  if (count > 0) {
    bundle.warnings[code] = (bundle.warnings[code] ?? 0) + count;
  }
}

export function pictureCount(recipe: Pick<BundleRecipe, "cover" | "stepPictures">): number {
  return (recipe.cover ? 1 : 0) + Object.keys(recipe.stepPictures).length;
}
