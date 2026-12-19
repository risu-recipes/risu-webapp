import type { Category } from "./category";
import type { CollectionVisibility } from "./collection";
import type { Label } from "./label";
import type { EntrySourceType, MealPlanSlot, RuleInput } from "./mealPlan";
import type { NotificationPreferences } from "./notification";
import type { Recipe, RecipeOwner, SavedRecipe } from "./recipe";
import type { ShoppingGroups } from "./shopping";
import type { PublicUser } from "./user";

/** Counts up when the shape of the export changes in a way readers must handle */
export const exportFormatVersion = 1;

/** A recipe of the export: the recipe as the API shows it to its owner, plus where its pictures can be fetched (signed in) */
export type ExportedRecipe = Omit<Recipe, "lastCookedAt" | "saved"> & {
  /** Path on this server, or null */
  coverUrl: string | null;
  /** Step id to path on this server */
  stepPictureUrls: Record<string, string>;
};

export interface ExportedCookedEvent {
  id: string;
  recipeId: string;
  /** ISO time */
  cookedAt: string;
}

export interface ExportedCollection {
  id: string;
  name: string;
  description: string;
  visibility: CollectionVisibility;
  /** ISO time */
  createdAt: string;
  /** In the collection's order; recipes of other people appear as ids only */
  recipeIds: string[];
}

/** A reference to someone else's collection the user saved: its name and owner as last seen, no recipes */
export interface ExportedSavedCollection {
  collectionId: string;
  name: string;
  owner: RecipeOwner;
  /** Whether the user can still open it (it is still public and its owner still here) */
  available: boolean;
  /** ISO time */
  savedAt: string;
}

export interface ExportedRating {
  recipeId: string;
  stars: number;
  /** ISO time */
  updatedAt: string;
}

export interface ExportedPlanEntry {
  /** `YYYY-MM-DD` */
  date: string;
  slotId: string;
  /** The recipe's title when planned, or the manual text */
  title: string;
  /** Null for a manual text */
  recipeId: string | null;
  servings: number | null;
  note: string;
  source: { type: EntrySourceType; ruleName: string | null };
}

/** The user's own plan (not their household's): slots, fill rules and what is planned */
export interface ExportedMealPlan {
  fillDays: number;
  showPastDays: boolean;
  slots: Pick<MealPlanSlot, "id" | "name" | "key" | "position">[];
  rules: (RuleInput & { id: string })[];
  entries: ExportedPlanEntry[];
}

/** `GET /api/v1/me/export`: everything the signed-in user owns, and nothing of anyone else's */
export interface UserExport {
  formatVersion: typeof exportFormatVersion;
  /** ISO time */
  exportedAt: string;
  profile: PublicUser;
  recipes: ExportedRecipe[];
  /** Categories the exported recipes are in; recipes refer to them by id */
  categories: Category[];
  /** Labels the user put on recipes (their own or saved ones) */
  labels: Label[];
  labelAssignments: { recipeId: string; labelId: string }[];
  /** Only the user's own entries, not their household's */
  cooked: ExportedCookedEvent[];
  /** References to other people's public recipes, not their content */
  saved: SavedRecipe[];
  /** The personal list (recipe groups and manual items); null when there is none. A household list belongs to the household and is not included */
  shoppingList: ShoppingGroups | null;
  household: { name: string; role: "manager" | "member" } | null;
  /** The user's own collections */
  collections: ExportedCollection[];
  /** References to other people's collections the user saved, newest first */
  savedCollections: ExportedSavedCollection[];
  /** The stars the user gave, to their own and other people's recipes */
  ratings: ExportedRating[];
  /** The kinds that apply to the user and the channels they chose (or the defaults) */
  notificationPreferences: NotificationPreferences["kinds"];
  /** The personal plan; null when the user never opened it. A household plan belongs to the household and is not included */
  mealPlan: ExportedMealPlan | null;
}
