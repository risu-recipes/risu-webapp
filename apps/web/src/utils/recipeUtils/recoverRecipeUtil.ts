import type { RecipeDraft } from "../../models/recipe";
import { i18n } from "../../i18n/i18n";
import { generateId } from "../idUtils";
import { elapsedTimeString } from "../timeUtils";
import { normalizeIngredientRefs } from "./normalizeIngredientRefs";
import { normalizeSources } from "./normalizeSources";

const RecoverRecipeKey = "RecentRecipe";
const MAX_SIZE = 5;

export interface BackupRecipe {
  id: string;
  recipe: RecipeDraft;
  timestamp: number;
}

export interface BackupSummary {
  id: string;
  title: string;
  timestamp: number;
}

/** The stored backups; corrupt or unreadable storage counts as no backups. */
function readBackups(): BackupRecipe[] {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(RecoverRecipeKey) ?? "[]"
    );
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is BackupRecipe =>
        typeof b?.id === "string" &&
        typeof b.timestamp === "number" &&
        typeof b.recipe === "object" &&
        b.recipe !== null
    );
  } catch {
    return [];
  }
}

/** Adds a backup; one with the same title is replaced, only the newest `MAX_SIZE` stay. */
export function upsertBackup(
  backups: BackupRecipe[],
  recipe: RecipeDraft,
  id: string,
  now: number
): BackupRecipe[] {
  const others = backups.filter((b) => b.recipe.title !== recipe.title);
  return [...others, { id, recipe, timestamp: now }].slice(-MAX_SIZE);
}

/** Summaries of the backups, newest first. */
export function listBackups(backups: BackupRecipe[]): BackupSummary[] {
  return backups
    .map((b) => ({ id: b.id, title: b.recipe.title, timestamp: b.timestamp }))
    .sort((a, b) => b.timestamp - a.timestamp);
}

/** e.g. "Pancakes - 5 mins". */
export function formatBackupLabel(
  backup: Pick<BackupSummary, "title" | "timestamp">,
  now: number = Date.now()
): string {
  const elapsed = elapsedTimeString(new Date(backup.timestamp), new Date(now));
  return i18n.t("editor:restore.backupLabel", { title: backup.title, elapsed });
}

export function getBackupedRecipes(): BackupSummary[] {
  return listBackups(readBackups());
}

export function recoverRecipe(id: string): RecipeDraft | undefined {
  return readBackups().find((b) => b.id === id)?.recipe;
}

export function backupRecipe(recipe: RecipeDraft) {
  const backups = upsertBackup(readBackups(), recipe, generateId(), Date.now());
  localStorage.setItem(RecoverRecipeKey, JSON.stringify(backups));
}

/**
 * Puts a backed up recipe into the recipe being edited. Fields the backup
 * lacks stay as they are; language and visibility always stay those of the
 * current recipe.
 */
export function mergeBackup(current: RecipeDraft, backup: Partial<RecipeDraft>): RecipeDraft {
  return normalizeIngredientRefs({
    ...current,
    ...backup,
    language: current.language,
    visibility: current.visibility,
    // Backups of older versions hold 0 for "not rated"
    rating: "rating" in backup ? backup.rating || null : current.rating,
    sources: normalizeSources(backup.sources ?? current.sources),
  });
}
