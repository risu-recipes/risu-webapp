import type { ListChange } from "../utils/useListEditing";
import type { IngredientCategory } from "@/models/recipe";
import { useCallback, useRef, useState } from "react";
import { addIngredientLine, blankLineOf } from "../utils/ingredientGroups";
import { newIngredient } from "../utils/newIngredient";

/**
 * The line is the group's last ingredient; typed values are in the recipe at once (amount on blur or save).
 * Leaving closes it; a blank one goes.
 */
export function useIngredientLine(groups: IngredientCategory[], setGroups: ListChange<IngredientCategory>, onDropBlank: () => void) {
  // A new recipe starts with a blank line
  const [lineId, setLineId] = useState(() => blankLineOf(groups));
  // Leaving is noticed a moment late, when the next line may already be open, so this holds the current one
  const lineRef = useRef(lineId);

  const startLine = useCallback((groupIndex: number) => {
    const line = newIngredient();
    setGroups((all) => addIngredientLine(all, groupIndex, line));
    lineRef.current = line.id;
    setLineId(line.id);
  }, [setGroups]);

  const leaveLine = useCallback((id: string) => {
    if (lineRef.current !== id) return;
    lineRef.current = null;
    setLineId(null);
    onDropBlank();
  }, [onDropBlank]);

  return { lineId, startLine, leaveLine };
}
