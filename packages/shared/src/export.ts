import type { Category } from "./category";
import type { CollectionVisibility } from "./collection";
import type { PicturePosition } from "./image";
import type { Label } from "./label";
import type { EntrySourceType, MealPlanSlot, RuleInput } from "./mealPlan";
import type { Notification, NotificationPreferences } from "./notification";
import type { NutritionProfile } from "./nutrition/profile";
import type { Recipe, RecipeOwner, SavedRecipe } from "./recipe";
import type { ReportReason, ReportResolution, ReportStatus, ReportTargetType } from "./report";
import type { ExportedShareLink } from "./share";
import type { StoredShoppingGroups } from "./shopping";
import type { PublicUser } from "./user";
import type { Webhook } from "./webhook";

/**
 * Counts up when the shape of the export changes in a way readers must handle. 2: a zip with `export.json` and the
 * picture files (1 was the JSON alone, with links to the pictures on the server)
 */
export const exportFormatVersion = 2;

/** Name of the JSON document inside the export zip */
export const exportJsonName = "export.json";

/**
 * A recipe of the export: the recipe as the API shows it to its owner, plus where its pictures are in the zip. What the
 * server works out from its food list (each ingredient's food, the nutrition) is left out; an ingredient keeps its `food`.
 */
export type ExportedRecipe = Omit<Recipe, "lastCookedAt" | "saved" | "nutrition" | "ingredientFoods" | "myCopyId"> & {
  /** Path of the cover inside the zip, or null */
  coverFile: string | null;
  /** Step id to the path of its picture inside the zip */
  stepPictureFiles: Record<string, string>;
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
  /** Path of its own cover picture inside the zip; null without one */
  coverFile: string | null;
  /** Which part of that picture shows where it is cropped */
  coverPosition: PicturePosition;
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
  useUpIngredients: boolean;
  slots: Pick<MealPlanSlot, "id" | "name" | "key" | "position">[];
  rules: (RuleInput & { id: string })[];
  entries: ExportedPlanEntry[];
}

/** A report the user sent; the moderators' own notes stay on the server */
export interface ExportedReport {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  /** The title or name as it was when reported */
  targetTitle: string;
  targetOwnerName: string;
  reason: ReportReason;
  note: string | null;
  status: ReportStatus;
  resolution: ReportResolution | null;
  /** ISO times */
  createdAt: string;
  resolvedAt: string | null;
}

/** A webhook without its signing secret and delivery history */
export type ExportedWebhook = Pick<Webhook, "id" | "url" | "events" | "active" | "disabledReason" | "createdAt">;

/** `export.json` of `GET /api/v1/me/export`: everything the signed-in user owns, and nothing of anyone else's */
export interface UserExport {
  formatVersion: typeof exportFormatVersion;
  /** ISO time */
  exportedAt: string;
  profile: PublicUser;
  /** Path of the avatar inside the zip, when the user uploaded one */
  avatarFile: string | null;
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
  shoppingList: StoredShoppingGroups | null;
  household: { name: string; role: "manager" | "member" } | null;
  /** The user's own collections */
  collections: ExportedCollection[];
  /** References to other people's collections the user saved, newest first */
  savedCollections: ExportedSavedCollection[];
  /** The stars the user gave, to their own and other people's recipes */
  ratings: ExportedRating[];
  /** The kinds that apply to the user and the channels they chose (or the defaults) */
  notificationPreferences: NotificationPreferences["kinds"];
  /** The daily needs the user set for nutrition; null when they never did */
  nutritionProfile: NutritionProfile | null;
  /** The personal plan; null when the user never opened it. A household plan belongs to the household and is not included */
  mealPlan: ExportedMealPlan | null;
  /** The user's notifications, newest first */
  notifications: Notification[];
  /** Reports the user sent, newest first */
  reports: ExportedReport[];
  webhooks: ExportedWebhook[];
  /** Share links that still work or ran out; revoked ones are left out. Without the links themselves (see `ExportedShareLink`) */
  shareLinks: ExportedShareLink[];
}
