import type { RecipeDraft } from "@/models/recipe";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/authContext";
import { backupRecipe, changingBackups, getBackupDrafts, listBackups, mergeBackup, recoverRecipe, removeBackup } from "@/utils/recipeUtils/recipeBackups";

interface RecipeBackupsInput {
  /** The draft as typed so far, with the text in an open sheet and without a blank line */
  recipe: RecipeDraft;
  /** The saved recipe being edited; a new one has none */
  recipeId?: string;
  /** Marks every try to save a new recipe; kept in the backup, so it does after the app was closed in between, too */
  createId: string;
  /** Read when the editor goes away: whether there are changes that were not saved, worth a backup */
  hasUnsavedChanges: () => boolean;
  /** Goes on with a backed up draft; `createId` is the one it was tried to be saved with */
  onRestore: (recipe: RecipeDraft, createId?: string) => void;
}

/**
 * Backs up the draft when the editor goes away with unsaved changes: closing it, the page closing, or going to another
 * app (a phone may drop the page then without a word, for example while the camera is open). Gives the backups of the same
 * account that fit: of this saved recipe, or of new recipes for a new one. Only those that would change the form are listed.
 */
export function useRecipeBackups({ recipe, recipeId, createId, hasUnsavedChanges, onRestore }: RecipeBackupsInput) {
  const userId = useAuth().user?.id;
  const [stored] = useState(() => (userId ? getBackupDrafts(userId, recipeId ?? null) : []));
  // Follows the form: a backup that was just restored, or that matches what is typed, is no longer offered
  const backups = useMemo(() => listBackups(changingBackups(stored, recipe), recipeId ?? null), [stored, recipe, recipeId]);

  const recipeRef = useRef(recipe);
  const backUpRef = useRef(() => {});
  /** The one made while this editor was open */
  const madeRef = useRef<string>(undefined);

  useEffect(() => {
    backUpRef.current = () => {
      if (!userId) return;
      if (hasUnsavedChanges()) {
        madeRef.current = backupRecipe(userId, { recipeId: recipeId ?? null, createId, recipe: recipeRef.current }, madeRef.current);
      } else if (madeRef.current) {
        // Saved since then, so there is nothing to bring back
        removeBackup(userId, madeRef.current);
        madeRef.current = undefined;
      }
    };
  });

  useEffect(() => {
    // Leaving with unsaved changes is asked about by the editor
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

  /** Puts a backup into the form; false when it is gone */
  const restore = (id: string): boolean => {
    if (!userId || !recoverRecipe(userId, id)) return false;
    const found = stored.find((backup) => backup.id === id);
    if (found) onRestore(mergeBackup(recipe, found.recipe), found.createId);
    return found !== undefined;
  };

  return { backups, restore };
}
