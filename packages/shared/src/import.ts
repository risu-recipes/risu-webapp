import { z } from "zod";

/**
 * The kinds of file the import reads, in the order they are tried. The user never picks one: the server
 * recognizes the file and the preview says what it found. A format the web has no name for yet is shown as
 * "Recipes", so a new format on the server needs nothing else to work.
 */
export const importFormats = ["risu-export", "risu-export-v1", "risu-recipes", "schema-org", "nextcloud", "mealie", "tandoor", "paprika"] as const;
export type ImportFormat = (typeof importFormats)[number];

/** Default of `storage.max_import_mb` */
export const defaultMaxImportMb = 500;

/** `GET /api/v1/me/imports`: what the import page says before a file is chosen */
export interface ImportInfo {
  /** The largest file the server takes (`storage.max_import_mb`) */
  maxSizeMb: number;
  /** The ids of `importFormats` (and of any format the server has that this list does not name yet) */
  formats: string[];
}

/** Body of `POST /api/v1/me/imports/:id/run`: the switches of the preview. Recipes are always imported */
export const importRunSchema = z.strictObject({
  collections: z.boolean().default(true),
  /** Cooking history and the stars of the recipes */
  history: z.boolean().default(true),
  /** Replaces the personal meal plan and shopping list; off unless asked for */
  planning: z.boolean().default(false),
  /** Recipes with the same title as one of the user's own: left out, or imported anyway */
  duplicates: z.enum(["skip", "copy"]).default("skip"),
});
export type ImportRunInput = z.output<typeof importRunSchema>;

/** What the file holds that can be imported */
export interface ImportCounts {
  recipes: number;
  pictures: number;
  collections: number;
  cooked: number;
  ratings: number;
  planEntries: number;
  shoppingItems: number;
}

/** The switches the preview shows; only for things the file has */
export interface ImportOffers {
  collections: boolean;
  history: boolean;
  planning: boolean;
}

/**
 * Problems found while reading the file, each with how often it happened. `recipe_unreadable`: an entry that is not
 * a recipe that can be saved (no title, broken JSON); `picture_unreadable`: a picture that is not an image or too
 * large; `pictures_not_included`: the format links to its pictures instead of holding them (the old Risu export)
 */
export const importWarningCodes = ["recipe_unreadable", "picture_unreadable", "pictures_not_included"] as const;
export type ImportWarningCode = (typeof importWarningCodes)[number];

export interface ImportWarning {
  code: ImportWarningCode;
  count: number;
}

/** Answer of `POST /api/v1/me/imports`: what was found in the file, nothing is saved yet */
export interface ImportPreview {
  id: string;
  fileName: string;
  sizeBytes: number;
  /** An id of `importFormats` */
  format: string;
  /** Who made the export and when, when the file says so */
  source: { name: string | null; exportedAt: string | null };
  counts: ImportCounts;
  /** Titles of recipes in the file that one of the user's own recipes already has */
  duplicates: string[];
  /** How many recipes of the file have one of those titles (a file may hold a title twice) */
  duplicateCount: number;
  offers: ImportOffers;
  warnings: ImportWarning[];
}

export interface ImportProgress {
  recipes: { done: number; total: number };
  pictures: { done: number; total: number };
}

/** What an import added, and what it left out and why */
export interface ImportSummary {
  imported: {
    recipes: number;
    pictures: number;
    collections: number;
    cooked: number;
    ratings: number;
    labels: number;
    /** Categories the import created (only admins may) */
    newCategories: number;
    planEntries: number;
    shoppingItems: number;
  };
  skipped: {
    /** Titles of the recipes left out because the user has one of that title */
    duplicates: string[];
    /** Entries of the file that are not a recipe that can be saved */
    recipes: number;
    /** Pictures that are not images, too large, or (old Risu export) only links */
    pictures: number;
    /** Category names this server does not have and the user may not create: those recipes are uncategorised there */
    categories: number;
    /** Labels this server does not have and the user may not create */
    labels: number;
    /** References to other people's recipes and collections the user saved: they stay on the old server */
    savedRecipes: number;
    savedCollections: number;
    /** Collection entries, ratings and cooking history of recipes that are not in the file (other people's) */
    otherEntries: number;
  };
}

export const importStates = ["ready", "running", "done", "failed"] as const;
export type ImportState = (typeof importStates)[number];

/** `GET /api/v1/me/imports/:id`: the preview, and while it runs or once done its progress and summary */
export interface ImportJob {
  id: string;
  state: ImportState;
  preview: ImportPreview;
  progress: ImportProgress | null;
  summary: ImportSummary | null;
}
