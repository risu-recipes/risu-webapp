import type { Diet, FoodContent } from "@risu/shared/foods/contents";
import type { PicturePosition } from "@risu/shared/image";
import type { ImportWarningCode } from "@risu/shared/import";
import type { EntrySourceType, RuleLabelScope } from "@risu/shared/mealPlan";
import type { RecipeInput } from "@risu/shared/recipe";
import type { OutsideRecipe } from "../../recipes/outsideRecipe";

/** Throws when unreadable */
export type PictureSource = () => Promise<Uint8Array>;

/** Leaves out what the import decides itself: owner, visibility, categories and rating */
export type RecipeFields = Omit<RecipeInput, "visibility" | "categoryIds" | "rating" | "language"> & { language: string | undefined };

export interface BundleRecipe {
  /** Id in the file, referenced by collections, history and plan */
  key: string;
  fields: RecipeFields;
  /** Matched by name; an admin's import creates them */
  categories: string[];
  /** Kept only where a category of that name exists */
  tags: string[];
  /** Only the Risu export has labels */
  labels: string[];
  /** 1 to 5 */
  rating: number | null;
  createdAt: Date | null;
  cover: PictureSource | null;
  /** Risu export only */
  coverPosition?: PicturePosition;
  /** By the step's id in `fields` */
  stepPictures: Record<string, PictureSource>;
}

export interface BundleCollection {
  name: string;
  description: string;
  recipeKeys: string[];
  /** Risu export only */
  cover?: PictureSource | null;
  coverPosition?: PicturePosition;
}

export interface BundleCooked {
  recipeKey: string;
  cookedAt: Date;
}

/** A recipe of another server or a source, cooked without a copy */
export interface BundleCookedElsewhere {
  peerKey: string;
  recipeId: string;
  title: string;
  cookedAt: Date;
}

export interface BundleMealPlan {
  fillDays: number;
  useUpIngredients: boolean;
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
    diet: Diet | null;
    avoids: FoodContent[];
    ignoreDietaryNeeds: boolean;
    includeDiscover: boolean;
  }[];
  entries: {
    date: string;
    slotKey: string;
    title: string;
    recipeKey: string | null;
    /** Without `pictures`, which a file does not have */
    outside: OutsideRecipe | null;
    servings: number | null;
    note: string;
    sourceType: EntrySourceType;
    ruleName: string | null;
  }[];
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
  recipes: { recipeKey: string | null; outsideRef: string | null; recipeTitle: string; amountMultiplier: number; amountsTo: { amount: number; unit: string }; partial: boolean; items: BundleShoppingItem[] }[];
  manual: BundleShoppingItem[];
}

/** Each format reads into this; all later steps use only it */
export interface ImportBundle {
  source: { name: string | null; exportedAt: string | null };
  recipes: BundleRecipe[];
  collections: BundleCollection[];
  cooked: BundleCooked[];
  /** This and the next two: Risu export only */
  cookedElsewhere: BundleCookedElsewhere[];
  mealPlan: BundleMealPlan | null;
  shoppingList: BundleShoppingList | null;
  /** Belongs to other people, so not imported */
  references: { savedRecipes: number; savedCollections: number; otherEntries: number };
  warnings: Partial<Record<ImportWarningCode, number>>;
  tally: {
    /** The keys given out so far, each with the last number added to it to tell repeats apart */
    keys: Map<string, number>;
    /** The length of all recipes as JSON */
    characters: number;
  };
}

/** Undefined for unknown keys and names */
export interface BundleLookups {
  recipeIdOf: (key: string) => string | undefined;
  categoryIdOf: (name: string) => string | undefined;
  labelIdOf: (text: string) => string | undefined;
}

/** The user is told the file cannot be read */
export class BundleTooLargeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BundleTooLargeError";
  }
}

export function emptyBundle(source: ImportBundle["source"] = { name: null, exportedAt: null }): ImportBundle {
  return { source, recipes: [], collections: [], cooked: [], cookedElsewhere: [], mealPlan: null, shoppingList: null, references: { savedRecipes: 0, savedCollections: 0, otherEntries: 0 }, warnings: {}, tally: { keys: new Map(), characters: 0 } };
}

export function warn(bundle: Pick<ImportBundle, "warnings">, code: ImportWarningCode, count = 1): void {
  if (count > 0) {
    bundle.warnings[code] = (bundle.warnings[code] ?? 0) + count;
  }
}

export function pictureCount(recipe: Pick<BundleRecipe, "cover" | "stepPictures">): number {
  return (recipe.cover ? 1 : 0) + Object.keys(recipe.stepPictures).length;
}
