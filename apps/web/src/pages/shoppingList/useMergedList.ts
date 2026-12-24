import type { ShoppingList } from "@risu/shared/shopping";
import type { MergedList } from "@risu/shared/shoppingMerge";
import { mergeItems } from "@risu/shared/shoppingMerge";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useUnitSystem } from "@/hooks/useUnitSystem";

const emptyList: Pick<ShoppingList, "recipes" | "manual"> = { recipes: [], manual: [] };

/**
 * The list as one line per ingredient, amounts in the user's unit setting: by the food the server gave each item
 * (named in the app's language), else by name
 */
export function useMergedList(list: ShoppingList | null): MergedList {
  const units = useUnitSystem();
  const { i18n } = useTranslation();
  const language = i18n.language;
  return useMemo(() => mergeItems(list ?? emptyList, { units, language }), [list, units, language]);
}
