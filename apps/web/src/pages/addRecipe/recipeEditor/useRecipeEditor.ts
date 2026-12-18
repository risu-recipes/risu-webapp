import type { FormEvent } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import type { StepPictureControls } from "../stepsSection/stepPicture";
import type { RecipeProblem } from "../utils/validateRecipe";
import { toast } from "@heroui/react";
import { stepPictureUrl } from "@risu/shared/image";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { isApiRequestError } from "../../../api/client";
import { useAuth } from "../../../contexts/authContext";
import { useCategories } from "../../../hooks/useCategories";
import { usePhotoEditor } from "../photoSection/usePhotoEditor";
import { useStepPictures } from "../photoSection/useStepPictures";
import { buildSavePayload } from "../utils/editorRecipe";
import { photoFailureMessage } from "../utils/photoFailure";
import { applyRecipeJson, recipeToJson } from "../utils/recipeJson";
import { saveRecipe } from "../utils/saveRecipe";
import { stepPictureSource } from "../utils/stepPictures";
import { hasUnsavedChanges } from "../utils/unsavedChanges";
import { validateRecipe } from "../utils/validateRecipe";
import { useLeaveGuard } from "./useLeaveGuard";
import { useUnsavedChanges } from "./useUnsavedChanges";

/** The saved recipe's pictures; a new recipe has none. */
export interface SavedPictures {
  id: string;
  hasCover: boolean;
  stepPictureIds: string[];
  imageVersion: number;
}

export const noPictures: SavedPictures = { id: "", hasCover: false, stepPictureIds: [], imageVersion: 0 };

interface RecipeEditorInput {
  /** Set when editing an existing recipe. */
  recipeId?: string;
  /** Read once; the editor owns the state from then on. */
  initialRecipe: RecipeDraft;
  saved: SavedPictures;
  /** The `updatedAt` of the recipe being edited; read once, like `initialRecipe`. */
  baseUpdatedAt?: string;
}

/** The state of the recipe editor: the draft, its JSON view, pictures, validation, saving and what is unsaved. */
export function useRecipeEditor({ recipeId, initialRecipe, saved, baseUpdatedAt }: RecipeEditorInput) {
  const { t } = useTranslation("editor");
  const navigate = useNavigate();
  const { user } = useAuth();
  const allCategories = useCategories();
  const [initialJson] = useState(() => JSON.stringify(initialRecipe));
  // A live reload of the recipe must not move the base: the draft still starts from the old version
  const [base] = useState(baseUpdatedAt);
  const [recipe, setRecipe] = useState<RecipeDraft>(initialRecipe);
  /** What an applied JSON brought in, for the summary of what to check. */
  const [imported, setImported] = useState<RecipeDraft>();
  /** The JSON being edited; null while the form is shown. */
  const [json, setJson] = useState<string | null>(null);
  const [jsonError, setJsonError] = useState("");
  const [problems, setProblems] = useState<RecipeProblem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const photo = usePhotoEditor(saved.hasCover);
  const stepPictures = useStepPictures();

  const isDirty = hasUnsavedChanges(initialJson, recipe, photo.photoChange, stepPictures.changes, json);
  useUnsavedChanges(isDirty);
  const leaveGuard = useLeaveGuard(isDirty);

  const update = (patch: Partial<RecipeDraft>) => {
    setProblems([]);
    setRecipe((current) => ({ ...current, ...patch }));
  };

  const showJson = () => {
    setJson(recipeToJson(recipe));
    setJsonError("");
  };

  const changeJson = (value: string) => {
    setJson(value);
    setJsonError("");
  };

  /** Puts the JSON into the form; stays in the JSON view when it is invalid. */
  const previewJson = () => {
    const result = applyRecipeJson(recipe, json ?? "", allCategories);
    if (!result.success) {
      setJsonError(result.error);
      return;
    }
    if (json !== recipeToJson(recipe)) setImported(result.recipe);
    setRecipe(result.recipe);
    setJson(null);
  };

  const pictures: StepPictureControls = {
    srcFor: (stepId) => stepPictureSource(stepPictures.changes[stepId], stepPictureUrl(saved, stepId)),
    pick: (stepId, file) => void stepPictures.pick(stepId, file),
    remove: (stepId) => stepPictures.remove(stepId, saved.stepPictureIds.includes(stepId)),
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (photo.isCompressing || stepPictures.isCompressing) return;
    if (!user) {
      toast.danger(t("page.mustLogIn"));
      return;
    }
    const payload = buildSavePayload(recipe, (stepId) => pictures.srcFor(stepId) !== null);
    const found = validateRecipe(payload, recipe);
    if (found.length > 0) {
      setProblems(found);
      window.scrollTo({ top: 0 });
      return;
    }
    try {
      setIsSaving(true);
      const result = await saveRecipe(recipeId, payload, photo.photoChange, stepPictures.changes, base);
      if (result.photoError) toast.danger(photoFailureMessage(result.photoError));
      leaveGuard.allowLeaving();
      if (recipeId) {
        // Replace edit page with home so back from recipe goes to home (avoids [recipe, recipe] in history)
        navigate("/", { replace: true });
        navigate(`/recipe/${result.id}`);
      } else {
        navigate(`/recipe/${result.id}`, { replace: true });
      }
    } catch (error) {
      console.error(error);
      // The draft stays as it is, so nothing typed is lost
      toast.danger(isApiRequestError(error) && error.code === "recipe_changed" ? t("page.changedElsewhere") : t("page.saveFailed"));
    } finally {
      setIsSaving(false);
    }
  };

  return {
    recipe,
    setRecipe,
    update,
    imported,
    allCategories,
    json,
    jsonError,
    showJson,
    changeJson,
    previewJson,
    problems,
    photo,
    pictures,
    isCompressing: photo.isCompressing || stepPictures.isCompressing,
    isDirty,
    isSaving,
    save,
    leaveGuard,
  };
}
