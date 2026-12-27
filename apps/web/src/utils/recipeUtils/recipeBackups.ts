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
  /** For a saved recipe: its `updatedAt` when the draft was started, so restoring it later does not go over a newer version unasked */
  baseUpdatedAt?: string;
  recipe: RecipeDraft;
  timestamp: number;
}

/** What a restored draft goes on with: the id its tries to save were sent with, and the version it is an edit of */
export type BackupOrigin = Pick<BackupRecipe, "id" | "createId" | "baseUpdatedAt">;

/** A draft that was saved: as the saved recipe `recipeId`, or as a new one with `createId` */
interface SavedDraft {
  recipeId?: string;
  createId?: string;
  /** The backup the draft was restored from */
  restoredId?: string;
}

export interface BackupSummary {
  id: string;
  title: string;
  timestamp: number;
}

/** Corrupt or unreadable storage counts as no backups */
function readBackups(userId: string): BackupRecipe[] {
  const stored = readJson(backupKey(userId));
  if (!Array.isArray(stored)) return [];
  return stored.filter(
    (b): b is BackupRecipe =>
      typeof b?.id === "string" &&
      typeof b.timestamp === "number" &&
      (typeof b.recipeId === "string" || b.recipeId === null) &&
      (typeof b.createId === "string" || b.createId === undefined) &&
      (typeof b.baseUpdatedAt === "string" || b.baseUpdatedAt === undefined) &&
      typeof b.recipe === "object" &&
      b.recipe !== null
  );
}

/** One per saved recipe and per new title; only the newest `MAX_SIZE` stay */
export function upsertBackup(backups: BackupRecipe[], added: BackupRecipe): BackupRecipe[] {
  const { recipeId, recipe } = added;
  const others = backups.filter((b) => (recipeId ? b.recipeId !== recipeId : b.recipeId !== null || b.recipe.title !== recipe.title));
  return [...others, added].slice(-MAX_SIZE);
}

export function listBackups(backups: BackupRecipe[], recipeId: string | null): BackupSummary[] {
  return backups
    .filter((b) => b.recipeId === recipeId)
    .map((b) => ({ id: b.id, title: b.recipe.title, timestamp: b.timestamp }))
    .sort((a, b) => b.timestamp - a.timestamp);
}

export function formatBackupLabel(
  backup: Pick<BackupSummary, "title" | "timestamp">,
  now: number = Date.now()
): string {
  const when = formatRelativeTime(new Date(backup.timestamp).toISOString(), new Date(now));
  return i18n.t("editor:restore.backupLabel", { title: backup.title.trim() || i18n.t("editor:restore.untitled"), when });
}

export function getBackupDrafts(userId: string, recipeId: string | null): BackupRecipe[] {
  return readBackups(userId).filter((b) => b.recipeId === recipeId);
}

/** One that merges into the same recipe is not worth offering */
export function changingBackups(backups: BackupRecipe[], current: RecipeDraft): BackupRecipe[] {
  const now = JSON.stringify(current);
  return backups.filter((b) => JSON.stringify(mergeBackup(current, b.recipe)) !== now);
}

export function recoverRecipe(userId: string, id: string): RecipeDraft | undefined {
  return readBackups(userId).find((b) => b.id === id)?.recipe;
}

/** `replaces` is the earlier backup of the same draft, whose title may have changed */
export function backupRecipe(userId: string, draft: Omit<BackupRecipe, "id" | "timestamp">, replaces?: string): string {
  const id = generateId();
  const backups = upsertBackup(readBackups(userId).filter((b) => b.id !== replaces), { ...draft, id, timestamp: Date.now() });
  writeJson(backupKey(userId), backups);
  return id;
}

/**
 * Older drafts of a saved recipe would be offered as unsaved work again. Other backups of a new recipe go too:
 * saved under the same id, they would replace it.
 */
export function forgetSavedDraft(userId: string, { recipeId, createId, restoredId }: SavedDraft) {
  const left = readBackups(userId)
    .filter((b) => b.id !== restoredId && (recipeId === undefined || b.recipeId !== recipeId))
    .map((b) => (createId !== undefined && b.createId === createId ? { ...b, createId: undefined } : b));
  writeJson(backupKey(userId), left);
}

export function detachBackup(userId: string, id: string) {
  writeJson(backupKey(userId), readBackups(userId).map((b) => (b.id === id ? { ...b, recipeId: null } : b)));
}

export function removeBackup(userId: string, id: string) {
  writeJson(backupKey(userId), readBackups(userId).filter((b) => b.id !== id));
}

export function clearRecipeBackups() {
  for (const key of storedKeys(backupKeyPrefix)) removeStored(key);
}

/** Missing fields stay; language and visibility always stay the current ones */
export function mergeBackup(current: RecipeDraft, backup: Partial<RecipeDraft>): RecipeDraft {
  return normalizeIngredientRefs({
    ...current,
    ...backup,
    language: current.language,
    visibility: current.visibility,
    sources: normalizeSources(backup.sources ?? current.sources),
  });
}

export function takeOverDraft(blank: RecipeDraft, backup: RecipeDraft): RecipeDraft {
  return mergeBackup({ ...blank, language: backup.language, visibility: backup.visibility }, backup);
}
