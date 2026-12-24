import type { RecipeDraft } from "../../models/recipe";
import { i18n } from "../../i18n/i18n";
import { generateId } from "../idUtils";
import { elapsedTimeString } from "../timeUtils";
import { normalizeIngredientRefs } from "./normalizeIngredientRefs";
import { normalizeSources } from "./normalizeSources";

/** Backups are kept per account, so a second account on the device never sees them */
const backupKeyPrefix = "RecentRecipe";
const backupKey = (userId: string) => `${backupKeyPrefix}:${userId}`;
const MAX_SIZE = 5;

export interface BackupRecipe {
  id: string;
  /** The saved recipe the draft is an edit of; null for a new recipe */
  recipeId: string | null;
  recipe: RecipeDraft;
  timestamp: number;
}

export interface BackupSummary {
  id: string;
  title: string;
  timestamp: number;
}

/** The stored backups of the account; corrupt or unreadable storage counts as no backups. */
function readBackups(userId: string): BackupRecipe[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(backupKey(userId)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is BackupRecipe =>
        typeof b?.id === "string" &&
        typeof b.timestamp === "number" &&
        (typeof b.recipeId === "string" || b.recipeId === null) &&
        typeof b.recipe === "object" &&
        b.recipe !== null
    );
  } catch {
    return [];
  }
}

/**
 * Adds a backup: one per saved recipe, and one per title among new recipes; only the newest `MAX_SIZE` stay.
 */
export function upsertBackup(
  backups: BackupRecipe[],
  recipe: RecipeDraft,
  recipeId: string | null,
  id: string,
  now: number
): BackupRecipe[] {
  const others = backups.filter((b) => (recipeId ? b.recipeId !== recipeId : b.recipeId !== null || b.recipe.title !== recipe.title));
  return [...others, { id, recipeId, recipe, timestamp: now }].slice(-MAX_SIZE);
}

/** Summaries of the backups that fit the editor (the same saved recipe, or new ones), newest first. */
export function listBackups(backups: BackupRecipe[], recipeId: string | null): BackupSummary[] {
  return backups
    .filter((b) => b.recipeId === recipeId)
    .map((b) => ({ id: b.id, title: b.recipe.title, timestamp: b.timestamp }))
    .sort((a, b) => b.timestamp - a.timestamp);
}

/** e.g. "Pancakes - 5 mins". */
export function formatBackupLabel(
  backup: Pick<BackupSummary, "title" | "timestamp">,
  now: number = Date.now()
): string {
  const elapsed = elapsedTimeString(new Date(backup.timestamp), new Date(now));
  return i18n.t("editor:restore.backupLabel", { title: backup.title.trim() || i18n.t("editor:restore.untitled"), elapsed });
}

export function getBackupedRecipes(userId: string, recipeId: string | null): BackupSummary[] {
  return listBackups(readBackups(userId), recipeId);
}

/** The stored backups that fit the editor (the same saved recipe, or new ones), with their drafts. */
export function getBackupDrafts(userId: string, recipeId: string | null): BackupRecipe[] {
  return readBackups(userId).filter((b) => b.recipeId === recipeId);
}

/** The backups that would change the recipe being edited; one that merges into the same recipe is not worth offering. */
export function changingBackups(backups: BackupRecipe[], current: RecipeDraft): BackupRecipe[] {
  const now = JSON.stringify(current);
  return backups.filter((b) => JSON.stringify(mergeBackup(current, b.recipe)) !== now);
}

export function recoverRecipe(userId: string, id: string): RecipeDraft | undefined {
  return readBackups(userId).find((b) => b.id === id)?.recipe;
}

/** Stores a backup and returns its id; `replaces` is the one made earlier of the same draft, whose title may have changed since */
export function backupRecipe(userId: string, recipeId: string | null, recipe: RecipeDraft, replaces?: string): string {
  const id = generateId();
  const backups = upsertBackup(readBackups(userId).filter((b) => b.id !== replaces), recipe, recipeId, id, Date.now());
  localStorage.setItem(backupKey(userId), JSON.stringify(backups));
  return id;
}

export function removeBackup(userId: string, id: string) {
  localStorage.setItem(backupKey(userId), JSON.stringify(readBackups(userId).filter((b) => b.id !== id)));
}

/** Drops every backup on this device, of every account (and the unscoped ones of older versions); for sign-out */
export function clearRecipeBackups() {
  for (const key of Object.keys(localStorage)) {
    if (key === backupKeyPrefix || key.startsWith(`${backupKeyPrefix}:`)) localStorage.removeItem(key);
  }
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
