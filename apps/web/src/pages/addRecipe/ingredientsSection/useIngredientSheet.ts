import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import type { ListChange } from "../utils/useListEditing";
import type { Ingredient, IngredientCategory } from "@/models/recipe";
import { useCallback, useEffect, useRef, useState } from "react";
import { neighbourOfIngredient, placeOfIngredient, removeIngredient, saveIngredient } from "../utils/ingredientGroups";

interface OpenedIngredient {
  /** Each opening starts with fresh fields */
  key: number;
  ingredient: Ingredient;
  groupIndex: number;
}

/** Works on a copy until Save. After delete, focus goes to the neighbour row or add button. */
export function useIngredientSheet(groups: IngredientCategory[], setGroups: ListChange<IngredientCategory>, onPending: (patch: RecipePatch | null) => void) {
  const [opened, setOpened] = useState<OpenedIngredient | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const groupsRef = useRef(groups);
  const focusAfterRef = useRef<string | null>(null);

  useEffect(() => {
    groupsRef.current = groups;
  }, [groups]);

  const open = useCallback((id: string) => {
    const place = placeOfIngredient(groupsRef.current, id);
    const ingredient = place && groupsRef.current[place.groupIndex]?.ingredients[place.index];
    if (!ingredient) return;
    setOpened((last) => ({ key: (last?.key ?? 0) + 1, ingredient, groupIndex: place.groupIndex }));
    setIsOpen(true);
  }, []);

  const close = () => {
    setIsOpen(false);
    onPending(null);
  };

  const save = (ingredient: Ingredient) => {
    setGroups((all) => saveIngredient(all, ingredient));
    close();
  };

  const remove = () => {
    if (!opened) return;
    const { ingredient, groupIndex } = opened;
    const neighbour = neighbourOfIngredient(groups, ingredient.id);
    focusAfterRef.current = neighbour ? `[data-ingredient="${neighbour}"]` : `[data-add-row="${groupIndex}"]`;
    setGroups((all) => removeIngredient(all, ingredient.id));
    close();
  };

  /** Selects the element to focus once the sheet is gone; null when the dialog restores the focus itself */
  const takeFocusAfter = useCallback(() => {
    const selector = focusAfterRef.current;
    focusAfterRef.current = null;
    return selector;
  }, []);

  return {
    opened,
    isOpen,
    open,
    close,
    save,
    remove,
    takeFocusAfter,
    draft: (ingredient: Ingredient) => onPending((recipe) => ({ ingredientCategories: saveIngredient(recipe.ingredientCategories, ingredient) })),
  };
}
