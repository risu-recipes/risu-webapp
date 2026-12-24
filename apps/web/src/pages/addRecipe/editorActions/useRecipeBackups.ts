import type { RecipeDraft } from "../../../models/recipe";
import type { BackupRecipe } from "../../../utils/recipeUtils/recoverRecipeUtil";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../../contexts/authContext";
import { backupRecipe, changingBackups, getBackupDrafts, listBackups, mergeBackup, recoverRecipe, removeBackup } from "../../../utils/recipeUtils/recoverRecipeUtil";
import { withoutBlankIngredients } from "../utils/editorRecipe";

interface RecipeBackupsInput {
  /** The draft as typed so far, text in an open sheet included */
  recipe: RecipeDraft;
  /** The saved recipe being edited; a new one has none */
  recipeId?: string;
  /** Read when the editor goes away: whether there are changes that were not saved, worth a backup */
  hasUnsavedChanges: () => boolean;
  setRecipe: (recipe: RecipeDraft) => void;
}

/** Backups of earlier versions hold the blank rows the editor had then */
const withoutBlankRows = (backup: BackupRecipe): BackupRecipe => ({
  ...backup,
  // Very old ones may lack a field
  recipe: Array.isArray(backup.recipe.ingredientCategories) ? withoutBlankIngredients(backup.recipe) : backup.recipe,
});

/**
 * Backs up the draft when the editor goes away with unsaved changes: closing it, the page closing, or going to another
 * app (a phone may drop the page then without a word, for example while the camera is open). Gives the backups of the same
 * account that fit: of this saved recipe, or of new recipes for a new one. Only those that would change the form are listed.
 */
export function useRecipeBackups({ recipe, recipeId, hasUnsavedChanges, setRecipe }: RecipeBackupsInput) {
  const userId = useAuth().user?.id;
  const [stored] = useState(() => (userId ? getBackupDrafts(userId, recipeId ?? null).map(withoutBlankRows) : []));
  // Follows the form: a backup that was just restored, or that matches what is typed, is no longer offered
  const backups = useMemo(() => listBackups(changingBackups(stored, withoutBlankIngredients(recipe)), recipeId ?? null), [stored, recipe, recipeId]);

  const recipeRef = useRef(recipe);
  const backUpRef = useRef(() => {});
  /** The one made while this editor was open */
  const madeRef = useRef<string>(undefined);

  useEffect(() => {
    backUpRef.current = () => {
      if (!userId) return;
      if (hasUnsavedChanges()) {
        madeRef.current = backupRecipe(userId, recipeId ?? null, recipeRef.current, madeRef.current);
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
    if (found) setRecipe(mergeBackup(recipe, found.recipe));
    return found !== undefined;
  };

  return { backups, restore };
}
