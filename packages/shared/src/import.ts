import { z } from "zod";

/** In the order tried; the server detects the file. Formats the web can't name show as "Recipes". */
export const importFormats = ["risu-export", "risu-recipes", "schema-org", "nextcloud", "mealie", "tandoor", "paprika"] as const;

/** Default of `storage.max_import_mb` */
export const defaultMaxImportMb = 500;

export interface ImportInfo {
  /** `storage.max_import_mb` */
  maxSizeMb: number;
  /** May include formats of a newer server that `importFormats` does not list */
  formats: string[];
}

/** `POST /api/v1/me/imports/:id/run`. Recipes are always imported. */
export const importRunSchema = z.strictObject({
  collections: z.boolean().default(true),
  /** History and stars */
  history: z.boolean().default(true),
  /** Replaces personal meal plan and shopping list */
  planning: z.boolean().default(false),
  /** What to do with recipes that have the same title as one of the user's own */
  duplicates: z.enum(["skip", "copy"]).default("skip"),
});
export type ImportRunInput = z.output<typeof importRunSchema>;

export interface ImportCounts {
  recipes: number;
  pictures: number;
  collections: number;
  cooked: number;
  ratings: number;
  planEntries: number;
  shoppingItems: number;
}

/** Only for things the file has */
export interface ImportOffers {
  collections: boolean;
  history: boolean;
  planning: boolean;
}

/** `recipe_unreadable`: no title, broken JSON, ...; `picture_unreadable`: not an image or too large */
export const importWarningCodes = ["recipe_unreadable", "picture_unreadable"] as const;
export type ImportWarningCode = (typeof importWarningCodes)[number];

export interface ImportWarning {
  code: ImportWarningCode;
  count: number;
}

/** `POST /api/v1/me/imports`: nothing is saved yet */
export interface ImportPreview {
  id: string;
  fileName: string;
  sizeBytes: number;
  format: string;
  /** When the file says so */
  source: { name: string | null; exportedAt: string | null };
  counts: ImportCounts;
  /** Titles the user already has */
  duplicates: string[];
  /** Can be more than `duplicates` has, as the file may hold a title twice */
  duplicateCount: number;
  offers: ImportOffers;
  warnings: ImportWarning[];
}

export interface ImportProgress {
  recipes: { done: number; total: number };
  pictures: { done: number; total: number };
}

export interface ImportSummary {
  imported: {
    recipes: number;
    pictures: number;
    collections: number;
    cooked: number;
    ratings: number;
    labels: number;
    /** Categories the import created, which only admins may do */
    newCategories: number;
    planEntries: number;
    shoppingItems: number;
  };
  skipped: {
    /** Left out as the user has that title */
    duplicates: string[];
    recipes: number;
    /** Pictures that are not images, too large, or named by the file but missing from it */
    pictures: number;
    /**
     * Category names that are unknown here and that the user may not create; those recipes have no category for
     * them
     */
    categories: number;
    labels: number;
    /** They stay on the old server */
    savedRecipes: number;
    savedCollections: number;
    /** Of recipes not in the file (other people's) */
    otherEntries: number;
  };
}

export const importStates = ["ready", "running", "done", "failed"] as const;
export type ImportState = (typeof importStates)[number];

export interface ImportJob {
  id: string;
  state: ImportState;
  preview: ImportPreview;
  progress: ImportProgress | null;
  summary: ImportSummary | null;
}
