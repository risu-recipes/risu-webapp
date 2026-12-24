import type { RecipeDraft } from "@/models/recipe";
import { i18n } from "@/i18n/i18n";
import { formatRelativeTime } from "../dates/formatRelativeTime";
import { readJson, removeStored, storedKeys, writeJson } from "../deviceStorage";
import { generateId } from "../idUtils";
import { normalizeIngredientRefs } from "./normalizeIngredientRefs";
import { normalizeSources } from "./normalizeSources";

/** Backups are kept per account, so a second account on the device never sees them */
const backupKeyPrefix = "risu.recipeBackups:";
const backupKey = (userId: string) => `${backupKeyPrefix}${userId}`;
const MAX_SIZE = 5;

export interface BackupRecipe {
  id: string;
  /** The saved recipe the draft is an edit of; null for a new recipe */
  recipeId: string | null;
  /** For a new recipe: the id its tries to save it were sent with, so one more try after closing the app counts as the same */
  createId?: string;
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
  const stored = readJson(backupKey(userId));
  if (!Array.isArray(stored)) return [];
  return stored.filter(
    (b): b is BackupRecipe =>
      typeof b?.id === "string" &&
      typeof b.timestamp === "number" &&
      (typeof b.recipeId === "string" || b.recipeId === null) &&
      (typeof b.createId === "string" || b.createId === undefined) &&
      typeof b.recipe === "object" &&
      b.recipe !== null
  );
}

/**
 * Adds a backup: one per saved recipe, and one per title among new recipes; only the newest `MAX_SIZE` stay.
 */
export function upsertBackup(backups: BackupRecipe[], added: BackupRecipe): BackupRecipe[] {
  const { recipeId, recipe } = added;
  const others = backups.filter((b) => (recipeId ? b.recipeId !== recipeId : b.recipeId !== null || b.recipe.title !== recipe.title));
  return [...others, added].slice(-MAX_SIZE);
}

/** Summaries of the backups that fit the editor (the same saved recipe, or new ones), newest first. */
export function listBackups(backups: BackupRecipe[], recipeId: string | null): BackupSummary[] {
  return backups
    .filter((b) => b.recipeId === recipeId)
    .map((b) => ({ id: b.id, title: b.recipe.title, timestamp: b.timestamp }))
    .sort((a, b) => b.timestamp - a.timestamp);
}

/** e.g. "Pancakes - 5 minutes ago". */
export function formatBackupLabel(
  backup: Pick<BackupSummary, "title" | "timestamp">,
  now: number = Date.now()
): string {
  const when = formatRelativeTime(new Date(backup.timestamp).toISOString(), new Date(now));
  return i18n.t("editor:restore.backupLabel", { title: backup.title.trim() || i18n.t("editor:restore.untitled"), when });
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
export function backupRecipe(userId: string, draft: Omit<BackupRecipe, "id" | "timestamp">, replaces?: string): string {
  const id = generateId();
  const backups = upsertBackup(readBackups(userId).filter((b) => b.id !== replaces), { ...draft, id, timestamp: Date.now() });
  writeJson(backupKey(userId), backups);
  return id;
}

/**
 * Once the recipe is saved, what is left in the backups is the start of another one: saved under the same id it would
 * replace the recipe just saved
 */
export function forgetCreateId(userId: string, createId: string) {
  writeJson(backupKey(userId), readBackups(userId).map((b) => (b.createId === createId ? { ...b, createId: undefined } : b)));
}

/** Makes the draft of a saved recipe that is gone one of a new recipe, so a new recipe offers it too */
export function detachBackup(userId: string, id: string) {
  writeJson(backupKey(userId), readBackups(userId).map((b) => (b.id === id ? { ...b, recipeId: null } : b)));
}

export function removeBackup(userId: string, id: string) {
  writeJson(backupKey(userId), readBackups(userId).filter((b) => b.id !== id));
}

/** Drops every backup on this device, of every account; for sign-out */
export function clearRecipeBackups() {
  for (const key of storedKeys(backupKeyPrefix)) removeStored(key);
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
    sources: normalizeSources(backup.sources ?? current.sources),
  });
}

/** The whole draft for a new recipe, with its own language and visibility; `blank` fills in what the backup lacks */
export function takeOverDraft(blank: RecipeDraft, backup: RecipeDraft): RecipeDraft {
  return mergeBackup({ ...blank, language: backup.language, visibility: backup.visibility }, backup);
}
