import type { ImportedRecipeResult } from "@risu/shared/recipe";
import type { FormEvent } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import type { StepPictureControls } from "../stepsSection/stepPicture";
import type { RecipeProblem } from "../utils/validateRecipe";
import { toast } from "@heroui/react";
import { stepPictureUrl } from "@risu/shared/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { isApiRequestError } from "../../../api/client";
import { getRecipe } from "../../../api/recipes";
import { useAuth } from "../../../contexts/authContext";
import { useCategories } from "../../../hooks/useCategories";
import { usePhotoEditor } from "../photoSection/usePhotoEditor";
import { useStepPictures } from "../photoSection/useStepPictures";
import { buildSavePayload, comparableRecipe, withoutBlankIngredients } from "../utils/editorRecipe";
import { photoFailureMessage } from "../utils/photoFailure";
import { applyRecipeJson, recipeToJson } from "../utils/recipeJson";
import { saveRecipe } from "../utils/saveRecipe";
import { stepPictureSource } from "../utils/stepPictures";
import { hasUnsavedChanges } from "../utils/unsavedChanges";
import { validateRecipe } from "../utils/validateRecipe";
import { useLeaveGuard } from "./useLeaveGuard";
import { useUnsavedChanges } from "./useUnsavedChanges";

/** A change of the draft: the fields to set, or a function of the current draft that returns them. */
export type RecipePatch = Partial<RecipeDraft> | ((current: RecipeDraft) => Partial<RecipeDraft>);

const applyPatch = (recipe: RecipeDraft, patch: RecipePatch): RecipeDraft => ({ ...recipe, ...(typeof patch === "function" ? patch(recipe) : patch) });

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
  /** Opens in the JSON view, to import a recipe (from "Export & import" in the settings); read once. */
  startInJson?: boolean;
}

/** The state of the recipe editor: the draft, its JSON view, pictures, validation, saving and what is unsaved. */
export function useRecipeEditor({ recipeId, initialRecipe, saved, baseUpdatedAt, startInJson = false }: RecipeEditorInput) {
  const { t } = useTranslation("editor");
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const allCategories = useCategories();
  const [initial] = useState(() => comparableRecipe(initialRecipe));
  // A live reload of the recipe must not move the base: the draft still starts from the old version, until the
  // person chooses to save over a newer one
  const [base, setBase] = useState(baseUpdatedAt);
  /** A save was refused because the recipe changed elsewhere since the edit started */
  const [hasConflict, setHasConflict] = useState(false);
  const [recipe, setRecipe] = useState<RecipeDraft>(initialRecipe);
  /** What an open sheet would change in the draft once it is saved; null while there is nothing */
  const [pending, setPending] = useState<{ patch: RecipePatch } | null>(null);
  /** What an applied JSON brought in, for the summary of what to check. */
  const [imported, setImported] = useState<RecipeDraft>();
  /** The JSON being edited; null while the form is shown. */
  const [json, setJson] = useState<string | null>(() => (startInJson ? recipeToJson(withoutBlankIngredients(initialRecipe)) : null));
  const [jsonError, setJsonError] = useState("");
  const [problems, setProblems] = useState<RecipeProblem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const photo = usePhotoEditor(saved.hasCover);
  const stepPictures = useStepPictures();

  // The line being typed in counts once something is in it, and text in an open sheet counts before it is saved there
  const typed = useMemo(() => withoutBlankIngredients(recipe), [recipe]);
  const draft = useMemo(() => (pending ? applyPatch(typed, pending.patch) : typed), [typed, pending]);

  const isDirty = hasUnsavedChanges(initial, draft, photo.photoChange, stepPictures.changes, json);
  useUnsavedChanges(isDirty);
  const leaveGuard = useLeaveGuard(isDirty);
  // Read when the editor goes away, after the last render: a saved draft is not worth a backup
  const isDirtyRef = useRef(isDirty);
  const isSavedRef = useRef(false);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  /** Changes the draft; a function gets the draft as it is then, so a section can change its part without the rest */
  const update = useCallback((patch: RecipePatch) => {
    // The same empty list, so nothing that shows problems renders again for a key press
    setProblems((current) => (current.length > 0 ? [] : current));
    setRecipe((current) => applyPatch(current, patch));
  }, []);

  /** Drops the ingredient line that was left blank. Not an edit: the problems a save just found stay. */
  const dropBlankIngredients = useCallback(() => setRecipe(withoutBlankIngredients), []);

  /** Reports what an open sheet holds, for the unsaved changes and the backup; null once it is saved or cancelled */
  const setPendingPatch = useCallback((patch: RecipePatch | null) => setPending(patch && { patch }), []);

  // The JSON view opened from the form has a history entry of its own (same route, a flag in the history state), so
  // the browser's back button closes the view instead of leaving the editor. The editor stays mounted throughout.
  const isJsonEntry = (location.state as { jsonView?: boolean } | null)?.jsonView === true;
  const wasJsonEntryRef = useRef(false);

  const dropJson = () => {
    setJson(null);
    setJsonError("");
  };

  // The entry went away (browser back, or hideJson below): the JSON edits go with it
  useEffect(() => {
    if (wasJsonEntryRef.current && !isJsonEntry) dropJson();
    wasJsonEntryRef.current = isJsonEntry;
  }, [isJsonEntry]);

  const showJson = () => {
    setJson(recipeToJson(typed));
    setJsonError("");
    navigate(`${location.pathname}${location.search}`, { state: { jsonView: true } });
  };

  /** Back to the form from the JSON view, dropping the JSON edits; the form keeps its state. */
  const hideJson = () => {
    // Going back through the history keeps the entries in step; the effect above drops the JSON
    if (isJsonEntry) navigate(-1);
    else dropJson();
  };

  const changeJson = (value: string) => {
    setJson(value);
    setJsonError("");
  };

  /** Puts JSON text into the form and closes the JSON view; false (and the view stays) when it is invalid. */
  const applyJson = (text: string, summarize: boolean): boolean => {
    const result = applyRecipeJson(typed, text, allCategories);
    if (!result.success) {
      setJsonError(result.error);
      return false;
    }
    const applied = withoutBlankIngredients(result.recipe);
    if (summarize) setImported(applied);
    setRecipe(applied);
    // Pop the JSON view's history entry, so a later back leaves the editor instead of reopening the view
    if (isJsonEntry) navigate(-1);
    dropJson();
    return true;
  };

  /** Puts the JSON into the form; stays in the JSON view when it is invalid. */
  const previewJson = () => {
    applyJson(json ?? "", json !== recipeToJson(typed));
  };

  /** A recipe read from a web page goes the way of "Preview recipe", and its picture becomes the cover, as if it was picked. Nothing is saved. */
  const importFromUrl = (result: ImportedRecipeResult): Promise<boolean> => {
    if (!applyJson(JSON.stringify(result.recipe), true)) return Promise.resolve(false);
    if (result.cover) {
      const bytes = Uint8Array.from(atob(result.cover.data), (char) => char.charCodeAt(0));
      void photo.pick(new File([bytes], "cover", { type: result.cover.contentType }));
    }
    return Promise.resolve(true);
  };

  const { changes: stepPictureChanges, pick: pickStepPicture, remove: removeStepPicture } = stepPictures;
  // Changes only with the pictures, so the step rows are not rendered again for every key press
  const pictures = useMemo<StepPictureControls>(() => ({
    srcFor: (stepId) => stepPictureSource(stepPictureChanges[stepId], stepPictureUrl(saved, stepId)),
    pick: (stepId, file) => void pickStepPicture(stepId, file),
    remove: (stepId) => removeStepPicture(stepId, saved.stepPictureIds.includes(stepId)),
  }), [stepPictureChanges, pickStepPicture, removeStepPicture, saved]);

  /** Saves over `baseVersion`; a newer version on the server refuses it, which opens the conflict question */
  const submit = async (baseVersion = base) => {
    if (photo.isCompressing || stepPictures.isCompressing) return;
    if (!user) {
      toast.danger(t("page.mustLogIn"));
      return;
    }
    const payload = buildSavePayload(typed, (stepId) => pictures.srcFor(stepId) !== null);
    const found = validateRecipe(payload, typed);
    if (found.length > 0) {
      setProblems(found);
      window.scrollTo({ top: 0 });
      return;
    }
    try {
      setIsSaving(true);
      const result = await saveRecipe(recipeId, payload, photo.photoChange, stepPictures.changes, baseVersion);
      if (result.photoError) toast.danger(photoFailureMessage(result.photoError));
      leaveGuard.allowLeaving();
      isSavedRef.current = true;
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
      if (isApiRequestError(error) && error.code === "recipe_changed") setHasConflict(true);
      else toast.danger(t("page.saveFailed"));
    } finally {
      setIsSaving(false);
    }
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  const conflict = {
    isOpen: hasConflict,
    keepEditing: () => setHasConflict(false),
    /** Saves this draft over the newer version */
    overwrite: async () => {
      setHasConflict(false);
      if (!recipeId) return;
      try {
        const latest = (await getRecipe(recipeId)).updatedAt;
        setBase(latest);
        await submit(latest);
      } catch (error) {
        console.error(error);
        toast.danger(t("page.saveFailed"));
      }
    },
    /** Drops this draft (it stays in the backups) and shows the newer version */
    discard: () => {
      setHasConflict(false);
      leaveGuard.allowLeaving();
      navigate(`/recipe/${recipeId}`, { replace: true });
    },
  };

  return {
    recipe,
    /** The recipe with what is typed in an open sheet and without a blank line: what a backup keeps */
    draft,
    setRecipe,
    update,
    dropBlankIngredients,
    setPendingPatch,
    imported,
    allCategories,
    json,
    isJsonEntry,
    jsonError,
    showJson,
    hideJson,
    changeJson,
    previewJson,
    importFromUrl,
    problems,
    photo,
    pictures,
    isCompressing: photo.isCompressing || stepPictures.isCompressing,
    isDirty,
    hasUnsavedChanges: () => isDirtyRef.current && !isSavedRef.current,
    isSaving,
    save,
    conflict,
    leaveGuard,
  };
}
