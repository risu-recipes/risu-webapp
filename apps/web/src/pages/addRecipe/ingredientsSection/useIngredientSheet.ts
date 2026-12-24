import type { Ingredient, IngredientCategory } from "../../../models/recipe";
import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import type { IngredientPlace } from "../utils/ingredientGroups";
import type { ListChange } from "../utils/useListEditing";
import { useCallback, useEffect, useRef, useState } from "react";
import { neighbourOfIngredient, placeOfIngredient, removeIngredient, saveIngredient } from "../utils/ingredientGroups";

interface OpenedIngredient {
  /** Counts the openings, so every one starts with fresh fields */
  key: number;
  ingredient: Ingredient;
  place: IngredientPlace;
}

/**
 * The sheet of one ingredient. It works on its own copy; `onPending` hears of every change so that the recipe counts as
 * changed, and Save puts it into the recipe. After a delete the focus goes to the neighbouring row, or to the group's
 * add button; otherwise the dialog itself gives it back to the row.
 */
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
    setOpened((last) => ({ key: (last?.key ?? 0) + 1, ingredient, place }));
    setIsOpen(true);
  }, []);

  const close = () => {
    setIsOpen(false);
    onPending(null);
  };

  const save = (ingredient: Ingredient, to: number) => {
    setGroups((all) => saveIngredient(all, ingredient, to));
    close();
  };

  const remove = () => {
    if (!opened) return;
    const { ingredient, place } = opened;
    const neighbour = neighbourOfIngredient(groups, ingredient.id);
    focusAfterRef.current = neighbour ? `[data-ingredient="${neighbour}"]` : `[data-add-row="${place.groupIndex}"]`;
    setGroups((all) => removeIngredient(all, ingredient.id));
    close();
  };

  /** Selects the element to focus once the sheet is gone; null when the dialog gives the focus back itself */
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
    draft: (ingredient: Ingredient, to: number) => onPending((recipe) => ({ ingredientCategories: saveIngredient(recipe.ingredientCategories, ingredient, to) })),
  };
}
