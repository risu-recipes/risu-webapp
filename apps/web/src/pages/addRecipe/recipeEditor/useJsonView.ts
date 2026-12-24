import type { ImportedRecipeResult } from "@risu/shared/recipe";
import type { RecipeCategory, RecipeDraft } from "@/models/recipe";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { withoutBlankIngredients } from "../utils/editorRecipe";
import { applyRecipeJson, recipeToJson } from "../utils/recipeJson";

interface JsonViewInput {
  /** The form's recipe, which the JSON shows and is merged into */
  recipe: RecipeDraft;
  allCategories: RecipeCategory[];
  /** Opens in the JSON view; read once */
  startInJson: boolean;
  /** Puts the recipe of a valid JSON into the form */
  onApply: (recipe: RecipeDraft) => void;
  /** Takes the picture of a recipe read from a web page as the cover */
  onCover: (picture: File) => void;
}

/** The recipe as JSON text in place of the form: to import one, or to edit it as text. */
export function useJsonView({ recipe, allCategories, startInJson, onApply, onCover }: JsonViewInput) {
  const navigate = useNavigate();
  const location = useLocation();
  /** The JSON being edited; null while the form is shown. */
  const [json, setJson] = useState<string | null>(() => (startInJson ? recipeToJson(recipe) : null));
  const [jsonError, setJsonError] = useState("");
  /** What an applied JSON brought in, for the summary of what to check. */
  const [imported, setImported] = useState<RecipeDraft>();

  // The view opened from the form has a history entry of its own (same route, a flag in the history state), so
  // the browser's back button closes the view instead of leaving the editor. The editor stays mounted throughout.
  const isJsonEntry = (location.state as { jsonView?: boolean } | null)?.jsonView === true;
  const wasJsonEntryRef = useRef(false);

  const dropJson = () => {
    setJson(null);
    setJsonError("");
  };

  // The entry went away (browser back, or `hideJson` below): the JSON edits go with it
  useEffect(() => {
    if (wasJsonEntryRef.current && !isJsonEntry) dropJson();
    wasJsonEntryRef.current = isJsonEntry;
  }, [isJsonEntry]);

  const showJson = () => {
    setJson(recipeToJson(recipe));
    setJsonError("");
    navigate(`${location.pathname}${location.search}`, { state: { jsonView: true } });
  };

  /** Back to the form, dropping the JSON edits; the form keeps its state. */
  const hideJson = () => {
    // Going back through the history keeps the entries in step; the effect above drops the JSON
    if (isJsonEntry) navigate(-1);
    else dropJson();
  };

  const changeJson = (value: string) => {
    setJson(value);
    setJsonError("");
  };

  /** Puts JSON text into the form and closes the view; false (and the view stays) when it is invalid. */
  const applyJson = (text: string, summarize: boolean): boolean => {
    const result = applyRecipeJson(recipe, text, allCategories);
    if (!result.success) {
      setJsonError(result.error);
      return false;
    }
    const applied = withoutBlankIngredients(result.recipe);
    if (summarize) setImported(applied);
    onApply(applied);
    // Pop the view's history entry, so a later back leaves the editor instead of reopening the view
    if (isJsonEntry) navigate(-1);
    dropJson();
    return true;
  };

  /** Puts the JSON into the form; stays in the JSON view when it is invalid. */
  const previewJson = () => {
    applyJson(json ?? "", json !== recipeToJson(recipe));
  };

  /** A recipe read from a web page goes the way of "Preview recipe", and its picture becomes the cover, as if it was picked. Nothing is saved. */
  const importFromUrl = (result: ImportedRecipeResult): Promise<boolean> => {
    if (!applyJson(JSON.stringify(result.recipe), true)) return Promise.resolve(false);
    if (result.cover) {
      const bytes = Uint8Array.from(atob(result.cover.data), (char) => char.charCodeAt(0));
      onCover(new File([bytes], "cover", { type: result.cover.contentType }));
    }
    return Promise.resolve(true);
  };

  return { json, isJsonEntry, jsonError, imported, showJson, hideJson, changeJson, previewJson, importFromUrl };
}
