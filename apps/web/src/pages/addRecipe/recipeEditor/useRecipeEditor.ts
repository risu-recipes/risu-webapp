import type { PicturePosition } from "@risu/shared/image";
import type { StepPictureControls } from "../stepsSection/stepPicture";
import type { RecipeDraft } from "@/models/recipe";
import type { BackupOrigin } from "@/utils/recipeUtils/recipeBackups";
import { centredPosition, stepPictureUrl } from "@risu/shared/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCategories } from "@/hooks/useCategories";
import { useLeaveGuard } from "@/hooks/useLeaveGuard";
import { usePhotoEditor } from "@/hooks/usePhotoEditor";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { generateId } from "@/utils/idUtils";
import { useStepPictures } from "../photoSection/useStepPictures";
import { comparableRecipe, withoutBlankIngredients } from "../utils/editorRecipe";
import { stepPictureSource } from "../utils/stepPictures";
import { hasUnsavedChanges } from "../utils/unsavedChanges";
import { useJsonView } from "./useJsonView";
import { useSaveRecipe } from "./useSaveRecipe";

/** A change of the draft: the fields to set, or a function of the current draft that returns them. */
export type RecipePatch = Partial<RecipeDraft> | ((current: RecipeDraft) => Partial<RecipeDraft>);

const applyPatch = (recipe: RecipeDraft, patch: RecipePatch): RecipeDraft => ({ ...recipe, ...(typeof patch === "function" ? patch(recipe) : patch) });

/** The saved recipe's pictures; a new recipe has none. */
export interface SavedPictures {
  id: string;
  hasCover: boolean;
  coverPosition: PicturePosition;
  stepPictureIds: string[];
  imageVersion: number;
}

export const noPictures: SavedPictures = { id: "", hasCover: false, coverPosition: centredPosition, stepPictureIds: [], imageVersion: 0 };

interface RecipeEditorInput {
  /** Set when editing an existing recipe. */
  recipeId?: string;
  /** Read once; the editor owns the state from then on. */
  initialRecipe: RecipeDraft;
  /** A draft that was not saved, to go on with instead; it counts as a change of `initialRecipe`. Read once */
  draft?: RecipeDraft;
  /** The backup `draft` was taken from */
  draftId?: string;
  savedPictures: SavedPictures;
  /** The `updatedAt` of the recipe being edited; read once, like `initialRecipe`. */
  baseUpdatedAt?: string;
  /** Opens in the JSON view, to import a recipe (from "Export & import" in the settings); read once. */
  startInJson?: boolean;
}

/**
 * The state of the recipe editor: the draft, its pictures and what is unsaved. Its JSON view (`useJsonView`) and saving it
 * (`useSaveRecipe`) have hooks of their own. The recipe is here three times:
 * - `recipe` is what the form shows, with the blank ingredient line one is about to type in
 * - `withoutBlanks`, without that line, is what is saved and what the JSON view shows
 * - `draft`, with what an open sheet would change too, tells whether something is unsaved, and is what a backup keeps
 */
export function useRecipeEditor({ recipeId, initialRecipe, draft: givenDraft, draftId, savedPictures, baseUpdatedAt, startInJson = false }: RecipeEditorInput) {
  const allCategories = useCategories();
  const [initialText] = useState(() => comparableRecipe(initialRecipe));
  const [recipe, setRecipe] = useState<RecipeDraft>(givenDraft ?? initialRecipe);
  /** Marks every try to save a new recipe, so one whose answer got lost is not saved twice */
  const [createId, setCreateId] = useState(generateId);
  /** The backup the form was filled from: saved with it, that is no unsaved work any more. One restored before it was replaced unsaved, so it stays */
  const [restoredId, setRestoredId] = useState(draftId);
  /** What an open sheet would change in the draft once it is saved; null while there is nothing */
  const [pending, setPending] = useState<{ patch: RecipePatch } | null>(null);
  const photo = usePhotoEditor(savedPictures);
  const stepPictures = useStepPictures();

  // The line being typed in counts once something is in it, and text in an open sheet counts before it is saved there
  const withoutBlanks = useMemo(() => withoutBlankIngredients(recipe), [recipe]);
  const draft = useMemo(() => (pending ? applyPatch(withoutBlanks, pending.patch) : withoutBlanks), [withoutBlanks, pending]);

  const jsonView = useJsonView({ recipe: withoutBlanks, allCategories, startInJson, onApply: setRecipe, onCover: (picture) => void photo.pick(picture) });

  const isDirty = hasUnsavedChanges(initialText, draft, photo, stepPictures.changes, jsonView.json);
  useUnsavedChanges(isDirty);
  const leaveGuard = useLeaveGuard(isDirty);

  const { changes: stepPictureChanges, pick: pickStepPicture, remove: removeStepPicture } = stepPictures;
  // Changes only with the pictures, so the step rows are not rendered again for every key press
  const pictures = useMemo<StepPictureControls>(() => ({
    srcFor: (stepId) => stepPictureSource(stepPictureChanges[stepId], stepPictureUrl(savedPictures, stepId)),
    pick: (stepId, file) => void pickStepPicture(stepId, file),
    remove: (stepId) => removeStepPicture(stepId, savedPictures.stepPictureIds.includes(stepId)),
  }), [stepPictureChanges, pickStepPicture, removeStepPicture, savedPictures]);

  const { problems, clearProblems, isCompressing, isSaving, isSavedRef, save, conflict, base, setBase } = useSaveRecipe({ recipeId, createId, recipe: withoutBlanks, baseUpdatedAt, restoredId, photo, stepPictures, pictures, leaveGuard });

  // Read when the editor goes away, after the last render: a saved draft is not worth a backup
  const isDirtyRef = useRef(isDirty);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  /** Changes the draft; a function gets the draft as it is then, so a section can change its part without the rest */
  const update = useCallback((patch: RecipePatch) => {
    clearProblems();
    setRecipe((current) => applyPatch(current, patch));
  }, [clearProblems]);

  /** Drops the ingredient line that was left blank. Not an edit: the problems a save just found stay. */
  const dropBlankIngredients = useCallback(() => setRecipe(withoutBlankIngredients), []);

  /**
   * Goes on with a backed up draft. `origin.createId` is what a new recipe was already tried to be saved with; a draft without
   * one is another recipe than what this editor may have tried to save, so it must not go over that. The draft of a saved
   * recipe is an edit of the version it was started from, not of the one loaded now: saving it over a newer one asks first
   */
  const restoreDraft = (backup: RecipeDraft, origin: BackupOrigin) => {
    setRecipe(backup);
    setCreateId(origin.createId ?? generateId());
    setRestoredId(origin.id);
    if (origin.baseUpdatedAt) setBase(origin.baseUpdatedAt);
  };

  /** Reports what an open sheet holds, for the unsaved changes and the backup; null once it is saved or cancelled */
  const setPendingPatch = useCallback((patch: RecipePatch | null) => setPending(patch && { patch }), []);

  return {
    recipe,
    /** The recipe with what is typed in an open sheet and without a blank line: what a backup keeps */
    draft,
    createId,
    /** The version of the saved recipe the draft is an edit of */
    baseUpdatedAt: base,
    restoreDraft,
    update,
    dropBlankIngredients,
    setPendingPatch,
    allCategories,
    ...jsonView,
    problems,
    photo,
    pictures,
    isCompressing,
    isDirty,
    hasUnsavedChanges: () => isDirtyRef.current && !isSavedRef.current,
    isSaving,
    save,
    conflict,
    leaveGuard,
  };
}
