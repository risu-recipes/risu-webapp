import type { FormEvent } from "react";
import type { useStepPictures } from "../photoSection/useStepPictures";
import type { StepPictureControls } from "../stepsSection/stepPicture";
import type { SaveTarget } from "../utils/storeRecipe";
import type { RecipeProblem } from "../utils/validateRecipe";
import type { useLeaveGuard } from "@/hooks/useLeaveGuard";
import type { usePhotoEditor } from "@/hooks/usePhotoEditor";
import type { RecipeDraft } from "@/models/recipe";
import { toast } from "@heroui/react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { getRecipe } from "@/api/recipes";
import { useAuth } from "@/contexts/authContext";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { photoFailureMessage } from "@/utils/photos/photoFailure";
import { forgetSavedDraft } from "@/utils/recipeUtils/recipeBackups";
import { buildSavePayload } from "../utils/editorRecipe";
import { storeRecipe } from "../utils/storeRecipe";
import { validateRecipe } from "../utils/validateRecipe";

interface SaveRecipeInput {
  recipeId?: string;
  createId: string;
  recipe: RecipeDraft;
  /** Read once */
  baseUpdatedAt?: string;
  /** Deleted once the draft is saved */
  restoredId?: string;
  photo: ReturnType<typeof usePhotoEditor>;
  stepPictures: ReturnType<typeof useStepPictures>;
  /** Tells which steps have a picture */
  pictures: StepPictureControls;
  leaveGuard: ReturnType<typeof useLeaveGuard>;
  onSaved?: (recipeId: string) => Promise<void>;
}

export function useSaveRecipe({ recipeId, createId, recipe, baseUpdatedAt, restoredId, photo, stepPictures, pictures, leaveGuard, onSaved }: SaveRecipeInput) {
  const { t } = useTranslation("editor");
  const navigate = useNavigate();
  const { fromRecipe = false } = (useLocation().state ?? {}) as { fromRecipe?: boolean };
  const { user } = useAuth();
  // A live reload must not move the base, as the draft still starts from the old version. Only saving over a newer
  // one or restoring a draft changes it.
  const [base, setBase] = useState(baseUpdatedAt);
  /** Set when saving was refused because the recipe changed elsewhere */
  const [conflictId, setConflictId] = useState<string | null>(null);
  const [problems, setProblems] = useState<RecipeProblem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const isSavedRef = useRef(false);
  const isCompressing = photo.isCompressing || stepPictures.isCompressing;

  // Same empty list, so problem views do not re-render on key presses
  const clearProblems = useCallback(() => setProblems((current) => (current.length > 0 ? [] : current)), []);

  /** A newer server version refuses it and opens the conflict question */
  const submit = async (target: SaveTarget = recipeId ? { recipeId, baseUpdatedAt: base } : { createId }) => {
    if (isCompressing) return;
    const payload = buildSavePayload(recipe, (stepId) => pictures.srcFor(stepId) !== null);
    const found = validateRecipe(payload, recipe);
    if (found.length > 0) {
      setProblems(found);
      window.scrollTo({ top: 0 });
      return;
    }
    try {
      setIsSaving(true);
      const result = await storeRecipe(target, payload, photo, stepPictures.changes);
      // Draft stays, nothing lost
      if (result.hasConflict) {
        setConflictId(result.id);
        return;
      }
      if (result.photoError) toast.danger(photoFailureMessage(result.photoError));
      // Saved is saved, whatever happens to the note about it
      await onSaved?.(result.id).catch(console.error);
      leaveGuard.allowLeaving();
      isSavedRef.current = true;
      if (user) forgetSavedDraft(user.id, recipeId ? { recipeId, restoredId } : { createId, restoredId });
      // Back to the page the editor was opened from, so the history does not hold the recipe twice
      if (fromRecipe) navigate(-1);
      else navigate(`/recipe/${result.id}`, { replace: true });
    } catch (error) {
      console.error(error);
      toast.danger(apiErrorMessage(error, t("page.saveFailed")));
    } finally {
      setIsSaving(false);
    }
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  const conflict = {
    isOpen: conflictId !== null,
    keepEditing: () => setConflictId(null),
    overwrite: async () => {
      if (!conflictId) return;
      setConflictId(null);
      setIsSaving(true);
      try {
        const latest = (await getRecipe(conflictId)).updatedAt;
        setBase(latest);
        await submit({ recipeId: conflictId, baseUpdatedAt: latest });
      } catch (error) {
        console.error(error);
        toast.danger(apiErrorMessage(error, t("page.saveFailed")));
      } finally {
        // Also when the draft has a problem and was not sent
        setIsSaving(false);
      }
    },
    /** The draft stays in the backups */
    discard: () => {
      setConflictId(null);
      leaveGuard.allowLeaving();
      navigate(`/recipe/${conflictId}`, { replace: true });
    },
  };

  return { problems, clearProblems, isCompressing, isSaving, isSavedRef, save, conflict, base, setBase };
}
