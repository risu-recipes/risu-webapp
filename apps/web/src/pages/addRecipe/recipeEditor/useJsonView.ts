import type { ImportedRecipeResult } from "@risu/shared/recipe";
import type { RecipeCategory, RecipeDraft } from "@/models/recipe";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { withoutBlankIngredients } from "../utils/editorRecipe";
import { applyRecipeJson, recipeToJson, withoutCodeFence } from "../utils/recipeJson";

interface JsonViewInput {
  /** Shown as JSON and merged into */
  recipe: RecipeDraft;
  allCategories: RecipeCategory[];
  /** Read once */
  startInJson: boolean;
  onApply: (recipe: RecipeDraft) => void;
  /** For a recipe read from a web page */
  onCover: (picture: File) => void;
}

interface ViewState {
  /** The import view was opened from the form */
  jsonView?: boolean;
  /** The JSON text was opened from the import view */
  jsonText?: boolean;
}

export function useJsonView({ recipe, allCategories, startInJson, onApply, onCover }: JsonViewInput) {
  const navigate = useNavigate();
  const location = useLocation();
  /** Null while the form shows */
  const [json, setJson] = useState<string | null>(() => (startInJson ? recipeToJson(recipe) : null));
  const [jsonError, setJsonError] = useState("");
  const [imported, setImported] = useState<RecipeDraft>();

  // The text has its own history entry: back goes text, import view, form
  const viewState = location.state as ViewState | null;
  const isText = json !== null && viewState?.jsonText === true;

  // Own history entry (same route, state flag), so browser back closes the view, not the editor, which stays mounted
  const isJsonEntry = viewState?.jsonView === true;
  const wasJsonEntryRef = useRef(false);

  const dropJson = () => {
    setJson(null);
    setJsonError("");
  };

  // Entry gone (browser back or `hideJson`): drop the JSON edits
  useEffect(() => {
    if (wasJsonEntryRef.current && !isJsonEntry) dropJson();
    wasJsonEntryRef.current = isJsonEntry;
  }, [isJsonEntry]);

  const showJson = () => {
    setJson(recipeToJson(recipe));
    setJsonError("");
    navigate(`${location.pathname}${location.search}`, { state: { jsonView: true } });
  };

  /** Edited text, else the recipe; empty `text` to paste into */
  const showText = (text = json?.trim() ? json : recipeToJson(recipe)) => {
    setJson(text);
    navigate(`${location.pathname}${location.search}`, { state: { ...viewState, jsonText: true } });
  };
  const editJson = (options?: { isEmpty: boolean }) => {
    setJsonError("");
    showText(options?.isEmpty ? "" : undefined);
  };

  /** The edits stay until the import view is left */
  const hideText = () => navigate(-1);

  /** Drops the JSON edits; the form keeps its state */
  const hideJson = () => {
    // History back keeps entries in step; the effect above drops the JSON
    if (isJsonEntry) navigate(-1);
    else dropJson();
  };

  const changeJson = (value: string) => {
    setJson(value);
    setJsonError("");
  };

  /** False (view stays) when invalid */
  const applyJson = (text: string, summarize: boolean): boolean => {
    const result = applyRecipeJson(recipe, text, allCategories);
    if (!result.success) {
      setJsonError(result.error);
      return false;
    }
    const applied = withoutBlankIngredients(result.recipe);
    if (summarize) setImported(applied);
    onApply(applied);
    // Pop the view entries, so a later back does not reopen them
    const entries = Number(isJsonEntry) + Number(isText);
    if (entries > 0) navigate(-entries);
    dropJson();
    return true;
  };

  const previewJson = () => {
    applyJson(withoutCodeFence(json ?? ""), json !== recipeToJson(recipe));
  };

  const importText = (text: string) => {
    const recipeText = withoutCodeFence(text);
    if (!applyJson(recipeText, true)) showText(recipeText);
  };

  /** Like "Preview recipe", with the picture as cover. Nothing is saved. */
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
