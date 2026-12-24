import type { IngredientCategory } from "../../../models/recipe";
import type { ListChange } from "../utils/useListEditing";
import { useCallback, useRef, useState } from "react";
import { addIngredientLine, blankLineOf } from "../utils/ingredientGroups";
import { newIngredient } from "../utils/newIngredient";

/**
 * Which ingredient is open as a line to type in; at most one, the last of its group. What is typed is in the recipe right
 * away (the amount once its field is left, which saving does too), so saving, the unsaved changes and the backup need
 * nothing special. Leaving a line closes it: a filled one is a
 * plain row then, a blank one goes.
 */
export function useIngredientLine(groups: IngredientCategory[], setGroups: ListChange<IngredientCategory>, onDropBlank: () => void) {
  // A new recipe comes with a blank ingredient, ready to type in
  const [lineId, setLineId] = useState(() => blankLineOf(groups));
  // The line as of now: leaving is noticed a moment later, when the next line may be open already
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
