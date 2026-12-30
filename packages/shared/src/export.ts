import type { Category } from "./category";
import type { CollectionVisibility } from "./collection";
import type { CommunityServer } from "./community";
import type { DietaryNeeds } from "./foods/dietaryNeeds";
import type { PicturePosition } from "./image";
import type { Label } from "./label";
import type { EntrySourceType, MealPlanSlot, RuleInput } from "./mealPlan";
import type { Notification, NotificationPreferences } from "./notification";
import type { NutritionProfile } from "./nutrition/profile";
import type { PeerRecipe } from "./peer";
import type { Recipe, RecipeOwner, SavedRecipe } from "./recipe";
import type { ReportReason, ReportResolution, ReportStatus, ReportTargetType } from "./report";
import type { ExportedShareLink } from "./share";
import type { StoredShoppingGroups } from "./shopping";
import type { PublicUser } from "./user";
import type { Webhook } from "./webhook";

/** Bump on breaking changes. 2 is a zip with pictures, 1 was JSON with picture links */
export const exportFormatVersion = 2;

export const exportJsonName = "export.json";

/** As the owner sees it, plus picture paths in the zip; no derived food data or nutrition */
export type ExportedRecipe = Omit<Recipe, "lastCookedAt" | "saved" | "nutrition" | "ingredientFoods" | "unsuitable" | "myCopyId"> & {
  coverFile: string | null;
  /** Step id to path in the zip */
  stepPictureFiles: Record<string, string>;
};

export interface ExportedCookedEvent {
  id: string;
  recipeId: string;
  /** ISO */
  cookedAt: string;
}

/** A recipe of another server or a source, cooked without a copy */
export interface ExportedCookedElsewhere {
  id: string;
  serverKey: string;
  recipeId: string;
  title: string;
  /** ISO */
  cookedAt: string;
}

export interface ExportedCollection {
  id: string;
  name: string;
  description: string;
  visibility: CollectionVisibility;
  /** ISO */
  createdAt: string;
  /** Other people's recipes appear as ids only */
  recipeIds: string[];
  coverFile: string | null;
  coverPosition: PicturePosition;
}

/** Someone else's saved collection, name and owner as last seen */
export interface ExportedSavedCollection {
  collectionId: string;
  name: string;
  owner: RecipeOwner;
  /** Whether the user can still open it: it is public and its owner still exists */
  available: boolean;
  /** ISO */
  savedAt: string;
}

export interface ExportedRating {
  recipeId: string;
  stars: number;
  /** ISO */
  updatedAt: string;
}

export interface ExportedPlanEntry {
  /** `YYYY-MM-DD` */
  date: string;
  slotId: string;
  /** The recipe's title when planned, or the manual text */
  title: string;
  /** Null for manual text and for a `copy` */
  recipeId: string | null;
  /** What the plan keeps of a recipe from another server or a source, without pictures */
  copy: { server: CommunityServer; originalUrl: string | null; recipe: PeerRecipe } | null;
  servings: number | null;
  note: string;
  source: { type: EntrySourceType; ruleName: string | null };
}

/** Personal plan, not the household's */
export interface ExportedMealPlan {
  fillDays: number;
  useUpIngredients: boolean;
  slots: Pick<MealPlanSlot, "id" | "name" | "key" | "position">[];
  rules: (RuleInput & { id: string })[];
  entries: ExportedPlanEntry[];
}

/** Without moderators' notes */
export interface ExportedReport {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  /** As it was when reported */
  targetTitle: string;
  targetOwnerName: string;
  reason: ReportReason;
  note: string | null;
  status: ReportStatus;
  resolution: ReportResolution | null;
  /** ISO */
  createdAt: string;
  resolvedAt: string | null;
}

/** No signing secret or delivery history */
export type ExportedWebhook = Pick<Webhook, "id" | "url" | "events" | "active" | "disabledReason" | "createdAt">;

/** `GET /api/v1/me/export`: all the user owns, nothing of others */
export interface UserExport {
  formatVersion: typeof exportFormatVersion;
  /** ISO */
  exportedAt: string;
  profile: PublicUser;
  /** Path inside the zip; null unless the user uploaded an avatar */
  avatarFile: string | null;
  recipes: ExportedRecipe[];
  /** Those of the exported recipes */
  categories: Category[];
  /** Includes labels the user put on saved recipes */
  labels: Label[];
  labelAssignments: { recipeId: string; labelId: string }[];
  /** Not the household's */
  cooked: ExportedCookedEvent[];
  cookedElsewhere: ExportedCookedElsewhere[];
  /** References only, no content */
  saved: SavedRecipe[];
  /** Personal list only, not the household's; null if none */
  shoppingList: StoredShoppingGroups | null;
  household: { name: string; role: "manager" | "member" } | null;
  collections: ExportedCollection[];
  /** Newest first */
  savedCollections: ExportedSavedCollection[];
  /** Given to own and others' recipes */
  ratings: ExportedRating[];
  /** Applicable kinds, chosen or default channels */
  notificationPreferences: NotificationPreferences["kinds"];
  /** Null if never set */
  nutritionProfile: NutritionProfile | null;
  dietaryNeeds: DietaryNeeds;
  /** Personal only; null if never opened */
  mealPlan: ExportedMealPlan | null;
  /** Newest first */
  notifications: Notification[];
  /** Newest first */
  reports: ExportedReport[];
  webhooks: ExportedWebhook[];
  /** Working or expired, not revoked, without URLs */
  shareLinks: ExportedShareLink[];
}
