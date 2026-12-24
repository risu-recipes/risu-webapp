import type { ImportedRecipeResult } from "@risu/shared/recipe";
import type { RecipeCategory, RecipeDraft } from "@/models/recipe";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { withoutBlankIngredients } from "../utils/editorRecipe";
import { applyRecipeJson, recipeToJson, withoutCodeFence } from "../utils/recipeJson";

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

interface ViewState {
  /** The import view, opened from the form */
  jsonView?: boolean;
  /** The JSON as text, opened from the import view */
  jsonText?: boolean;
}

/** The import view in place of the form, and behind it the recipe as JSON text. */
export function useJsonView({ recipe, allCategories, startInJson, onApply, onCover }: JsonViewInput) {
  const navigate = useNavigate();
  const location = useLocation();
  /** The JSON being edited; null while the form is shown. */
  const [json, setJson] = useState<string | null>(() => (startInJson ? recipeToJson(recipe) : null));
  const [jsonError, setJsonError] = useState("");
  /** What an applied JSON brought in, for the summary of what to check. */
  const [imported, setImported] = useState<RecipeDraft>();

  // The text has a history entry of its own as well, so back goes text, import view, form
  const viewState = location.state as ViewState | null;
  const isText = json !== null && viewState?.jsonText === true;

  // The view opened from the form has a history entry of its own (same route, a flag in the history state), so
  // the browser's back button closes the view instead of leaving the editor. The editor stays mounted throughout.
  const isJsonEntry = viewState?.jsonView === true;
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

  /** Shows the JSON as text: what was edited before, else the recipe; or an empty field to paste into. */
  const showText = (text = json?.trim() ? json : recipeToJson(recipe)) => {
    setJson(text);
    navigate(`${location.pathname}${location.search}`, { state: { ...viewState, jsonText: true } });
  };
  const editJson = (options?: { isEmpty: boolean }) => {
    setJsonError("");
    showText(options?.isEmpty ? "" : undefined);
  };

  /** Back from the text to the import view; its edits stay until that is left. */
  const hideText = () => navigate(-1);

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
    // Pop the entries of the views, so a later back leaves the editor instead of reopening them
    const entries = Number(isJsonEntry) + Number(isText);
    if (entries > 0) navigate(-entries);
    dropJson();
    return true;
  };

  /** Puts the JSON into the form; stays in the JSON view when it is invalid. */
  const previewJson = () => {
    applyJson(withoutCodeFence(json ?? ""), json !== recipeToJson(recipe));
  };

  /** The text of a file or an AI answer goes straight into the form, or is shown as text with what is wrong. */
  const importText = (text: string) => {
    const recipeText = withoutCodeFence(text);
    if (!applyJson(recipeText, true)) showText(recipeText);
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

  return { json, isText, isJsonEntry, jsonError, imported, showJson, hideJson, editJson, hideText, changeJson, previewJson, importText, importFromUrl };
}
