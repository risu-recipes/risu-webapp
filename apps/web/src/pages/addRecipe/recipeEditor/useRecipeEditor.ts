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

/** Fields, or a function of the current draft */
export type RecipePatch = Partial<RecipeDraft> | ((current: RecipeDraft) => Partial<RecipeDraft>);

const applyPatch = (recipe: RecipeDraft, patch: RecipePatch): RecipeDraft => ({ ...recipe, ...(typeof patch === "function" ? patch(recipe) : patch) });

export interface SavedPictures {
  id: string;
  hasCover: boolean;
  coverPosition: PicturePosition;
  stepPictureIds: string[];
  imageVersion: number;
}

export const noPictures: SavedPictures = { id: "", hasCover: false, coverPosition: centredPosition, stepPictureIds: [], imageVersion: 0 };

interface RecipeEditorInput {
  recipeId?: string;
  /** Read once */
  initialRecipe: RecipeDraft;
  /** An unsaved draft to go on with; it counts as a change of `initialRecipe`. Read once. */
  draft?: RecipeDraft;
  /** Read once */
  cover?: File;
  draftId?: string;
  savedPictures: SavedPictures;
  /** Read once */
  baseUpdatedAt?: string;
  /** From "Export & import" in settings; read once */
  startInJson?: boolean;
  /** Read once */
  createId?: string;
  onSaved?: (recipeId: string) => Promise<void>;
}

/**
 * `recipe`: form contents. `withoutBlanks`: minus the blank line, saved and shown as JSON. `draft`: plus open
 * sheet changes, for unsaved state and backup.
 */
export function useRecipeEditor({ recipeId, initialRecipe, draft: givenDraft, cover, draftId, savedPictures, baseUpdatedAt, startInJson = false, createId: givenCreateId, onSaved }: RecipeEditorInput) {
  const allCategories = useCategories();
  const [initialText] = useState(() => comparableRecipe(initialRecipe));
  const [recipe, setRecipe] = useState<RecipeDraft>(givenDraft ?? initialRecipe);
  /** So a save whose answer got lost is not repeated */
  const [createId, setCreateId] = useState(() => givenCreateId ?? generateId());
  /**
   * The backup this form was filled from; saving the form removes it. A backup restored earlier was replaced
   * unsaved, so it stays.
   */
  const [restoredId, setRestoredId] = useState(draftId);
  /** What an open sheet would change once it is saved; null while there is nothing */
  const [pending, setPending] = useState<{ patch: RecipePatch } | null>(null);
  const photo = usePhotoEditor(savedPictures);
  const [firstCover] = useState(cover);
  const { pick: pickPhoto } = photo;
  useEffect(() => {
    if (firstCover) void pickPhoto(firstCover);
  }, [firstCover, pickPhoto]);
  const stepPictures = useStepPictures();

  // The typed line counts once non-empty; open sheet text counts before saving
  const withoutBlanks = useMemo(() => withoutBlankIngredients(recipe), [recipe]);
  const draft = useMemo(() => (pending ? applyPatch(withoutBlanks, pending.patch) : withoutBlanks), [withoutBlanks, pending]);

  const jsonView = useJsonView({ recipe: withoutBlanks, allCategories, startInJson, onApply: setRecipe, onCover: (picture) => void photo.pick(picture) });

  const isDirty = hasUnsavedChanges(initialText, draft, photo, stepPictures.changes, jsonView.json);
  useUnsavedChanges(isDirty);
  const leaveGuard = useLeaveGuard(isDirty);

  const { changes: stepPictureChanges, pick: pickStepPicture, remove: removeStepPicture } = stepPictures;
  // Changes only with pictures, so step rows skip rendering on key presses
  const pictures = useMemo<StepPictureControls>(() => ({
    srcFor: (stepId) => stepPictureSource(stepPictureChanges[stepId], stepPictureUrl(savedPictures, stepId)),
    pick: (stepId, file) => void pickStepPicture(stepId, file),
    remove: (stepId) => removeStepPicture(stepId, savedPictures.stepPictureIds.includes(stepId)),
  }), [stepPictureChanges, pickStepPicture, removeStepPicture, savedPictures]);

  // Another draft restored into a new recipe is not what `onSaved` waits for
  const isGivenRecipe = recipeId !== undefined || createId === givenCreateId;
  const { problems, clearProblems, isCompressing, isSaving, isSavedRef, save, conflict, base, setBase } = useSaveRecipe({ recipeId, createId, recipe: withoutBlanks, baseUpdatedAt, restoredId, photo, stepPictures, pictures, leaveGuard, onSaved: isGivenRecipe ? onSaved : undefined });

  // Read on unmount: a saved draft needs no backup
  const isDirtyRef = useRef(isDirty);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  /** A function gets the current draft */
  const update = useCallback((patch: RecipePatch) => {
    clearProblems();
    setRecipe((current) => applyPatch(current, patch));
  }, [clearProblems]);

  /** Not an edit: save problems stay */
  const dropBlankIngredients = useCallback(() => setRecipe(withoutBlankIngredients), []);

  /**
   * A draft without `origin.createId` is another recipe than the one this editor may have tried to save, so it
   * needs a new id. A draft of a saved recipe keeps its base version, so saving over a newer one asks first.
   */
  const restoreDraft = (backup: RecipeDraft, origin: BackupOrigin) => {
    setRecipe(backup);
    setCreateId(origin.createId ?? generateId());
    setRestoredId(origin.id);
    if (origin.baseUpdatedAt) setBase(origin.baseUpdatedAt);
  };

  /** Null once saved or cancelled */
  const setPendingPatch = useCallback((patch: RecipePatch | null) => setPending(patch && { patch }), []);

  return {
    recipe,
    /** With open sheet text, without the blank line: what backups keep */
    draft,
    createId,
    baseUpdatedAt: base,
    /** Another recipe took the place of the one the editor was opened with */
    isReplaced: restoredId !== draftId || jsonView.imported !== undefined,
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
