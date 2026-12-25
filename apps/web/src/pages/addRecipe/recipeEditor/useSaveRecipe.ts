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
import { useNavigate } from "react-router";
import { getRecipe } from "@/api/recipes";
import { useAuth } from "@/contexts/authContext";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { photoFailureMessage } from "@/utils/photos/photoFailure";
import { forgetSavedDraft } from "@/utils/recipeUtils/recipeBackups";
import { buildSavePayload } from "../utils/editorRecipe";
import { storeRecipe } from "../utils/storeRecipe";
import { validateRecipe } from "../utils/validateRecipe";

interface SaveRecipeInput {
  /** Set when editing an existing recipe */
  recipeId?: string;
  /** Marks every try to save a new recipe */
  createId: string;
  recipe: RecipeDraft;
  /** The `updatedAt` of the recipe being edited; read once */
  baseUpdatedAt?: string;
  /** The backup the draft was restored from; it goes once the draft is saved */
  restoredId?: string;
  photo: ReturnType<typeof usePhotoEditor>;
  stepPictures: ReturnType<typeof useStepPictures>;
  /** What the steps show, which tells the steps that have a picture */
  pictures: StepPictureControls;
  leaveGuard: ReturnType<typeof useLeaveGuard>;
}

/** Saving the draft: what keeps it from being saved, the request, and the question when the recipe changed elsewhere meanwhile. */
export function useSaveRecipe({ recipeId, createId, recipe, baseUpdatedAt, restoredId, photo, stepPictures, pictures, leaveGuard }: SaveRecipeInput) {
  const { t } = useTranslation("editor");
  const navigate = useNavigate();
  const { user } = useAuth();
  // A live reload of the recipe must not move the base: the draft still starts from the old version, until the
  // person chooses to save over a newer one. A restored draft brings the version it was started from
  const [base, setBase] = useState(baseUpdatedAt);
  /** The recipe that changed elsewhere since the draft was started, so that saving was refused */
  const [conflictId, setConflictId] = useState<string | null>(null);
  const [problems, setProblems] = useState<RecipeProblem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const isSavedRef = useRef(false);
  const isCompressing = photo.isCompressing || stepPictures.isCompressing;

  // The same empty list, so nothing that shows problems renders again for a key press
  const clearProblems = useCallback(() => setProblems((current) => (current.length > 0 ? [] : current)), []);

  /** A newer version on the server refuses it, which opens the conflict question */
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
      // The draft stays as it is, so nothing typed is lost
      if (result.hasConflict) {
        setConflictId(result.id);
        return;
      }
      if (result.photoError) toast.danger(photoFailureMessage(result.photoError));
      leaveGuard.allowLeaving();
      isSavedRef.current = true;
      if (user) forgetSavedDraft(user.id, recipeId ? { recipeId, restoredId } : { createId, restoredId });
      if (recipeId) {
        // Replace edit page with home so back from recipe goes to home (avoids [recipe, recipe] in history)
        navigate("/", { replace: true });
        navigate(`/recipe/${result.id}`);
      } else {
        navigate(`/recipe/${result.id}`, { replace: true });
      }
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
    /** Saves this draft over the newer version */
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
    /** Drops this draft (it stays in the backups) and shows the newer version */
    discard: () => {
      setConflictId(null);
      leaveGuard.allowLeaving();
      navigate(`/recipe/${conflictId}`, { replace: true });
    },
  };

  return { problems, clearProblems, isCompressing, isSaving, isSavedRef, save, conflict, base, setBase };
}
