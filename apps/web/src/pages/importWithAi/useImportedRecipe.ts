import type { AiEstimate } from "@risu/shared/ai";
import type { RecipeDraft } from "@/models/recipe";
import { useState } from "react";
import { useCategories } from "@/hooks/useCategories";
import { currentLanguage } from "@/i18n/i18n";
import { getDefaultRecipe } from "@/models/recipe";
import { withoutBlankIngredients } from "../addRecipe/utils/editorRecipe";
import { applyRecipeJson } from "../addRecipe/utils/recipeJson";

export interface Imported {
  recipe: RecipeDraft;
  cover?: File;
  estimated: AiEstimate[];
}

/** Returns what is wrong with the recipe, or nothing once it shows */
export type OpenRecipe = (json: string, extras?: { cover?: File; estimated: AiEstimate[] }) => string | undefined;

export function useImportedRecipe() {
  const categories = useCategories();
  const [imported, setImported] = useState<Imported | null>(null);

  const open: OpenRecipe = (json, extras = { estimated: [] }) => {
    const result = applyRecipeJson(getDefaultRecipe(currentLanguage()), json, categories);
    if (!result.success) return result.error;
    setImported({ recipe: withoutBlankIngredients(result.recipe), ...extras });
    return undefined;
  };

  return { imported, open };
}
