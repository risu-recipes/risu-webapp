import type { RecipeDraft } from "@/models/recipe";
import type { BackupOrigin } from "@/utils/recipeUtils/recipeBackups";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/authContext";
import { backupRecipe, changingBackups, getBackupDrafts, listBackups, mergeBackup, recoverRecipe, removeBackup } from "@/utils/recipeUtils/recipeBackups";

interface RecipeBackupsInput {
  /** With the text in an open sheet, without a blank line */
  recipe: RecipeDraft;
  /** New recipes have none */
  recipeId?: string;
  /** Marks every try to save a new recipe; kept in the backup to survive an app restart */
  createId: string;
  /** Saved version the draft edits; kept in the backup */
  baseUpdatedAt?: string;
  /** Read on unmount: whether unsaved changes need a backup */
  hasUnsavedChanges: () => boolean;
  /** `origin` holds the id a save was tried with and the version the draft is an edit of */
  onRestore: (recipe: RecipeDraft, origin: BackupOrigin) => void;
}

/**
 * Backs up when the editor or page closes or is backgrounded (phones may drop it silently). Returns the
 * account's backups for this recipe (or new ones) that would change the form.
 */
export function useRecipeBackups({ recipe, recipeId, createId, baseUpdatedAt, hasUnsavedChanges, onRestore }: RecipeBackupsInput) {
  const userId = useAuth().user?.id;
  const [stored] = useState(() => (userId ? getBackupDrafts(userId, recipeId ?? null) : []));
  // A restored or matching backup is no longer offered
  const backups = useMemo(() => listBackups(changingBackups(stored, recipe), recipeId ?? null), [stored, recipe, recipeId]);

  const recipeRef = useRef(recipe);
  const backUpRef = useRef(() => {});
  /** Id of the backup made while this editor was open */
  const madeRef = useRef<string>(undefined);

  useEffect(() => {
    backUpRef.current = () => {
      if (!userId) return;
      if (hasUnsavedChanges()) {
        madeRef.current = backupRecipe(userId, { recipeId: recipeId ?? null, createId, baseUpdatedAt, recipe: recipeRef.current }, madeRef.current);
      } else if (madeRef.current) {
        // Saved since, so nothing to restore
        removeBackup(userId, madeRef.current);
        madeRef.current = undefined;
      }
    };
  });

  useEffect(() => {
    // The editor already asks before leaving
    const handleBeforeUnload = () => backUpRef.current();
    const handleVisibility = () => document.visibilityState === "hidden" && backUpRef.current();
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibility);
      backUpRef.current();
    };
  }, []);

  useEffect(() => {
    recipeRef.current = recipe;
  }, [recipe]);

  /** False when the backup is gone */
  const restore = (id: string): boolean => {
    if (!userId || !recoverRecipe(userId, id)) return false;
    const found = stored.find((backup) => backup.id === id);
    if (found) onRestore(mergeBackup(recipe, found.recipe), { id, createId: found.createId, baseUpdatedAt: found.baseUpdatedAt });
    return found !== undefined;
  };

  return { backups, restore };
}
