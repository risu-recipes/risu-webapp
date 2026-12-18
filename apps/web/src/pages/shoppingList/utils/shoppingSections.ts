import type { MergedLine, MergedList, ShoppingList, ShoppingRecipeGroup } from "@risu/shared/shopping";
import { isAdjusted, scaledAmount } from "@risu/shared/shopping";
import { splitGroups } from "./shoppingListUtils";

export type ShoppingMode = "recipes" | "merged";

/** A ticked-off row, the same whichever way the list is shown */
export interface CheckedRow {
  key: string;
  name: string;
  amount: number | null;
  unit: string;
  /** Manual items have no "to taste" */
  manual: boolean;
  /** Already converted (merged lines); `unit` is then a unit id */
  converted: boolean;
  /** Scaled to other servings, so the unit is picked by size */
  adjusted: boolean;
  itemIds: string[];
}

export interface ShoppingSections {
  /** Open manual items, one line each */
  manual: MergedLine[];
  /** Open groups per recipe (the recipes view) */
  recipes: ShoppingRecipeGroup[];
  /** Open merged lines (the merged view) */
  lines: MergedLine[];
  checked: CheckedRow[];
}

const rowOfLine = (line: MergedLine): CheckedRow => ({ key: line.key, name: line.name, amount: line.amount, unit: line.unit, manual: line.manual, converted: line.converted, adjusted: false, itemIds: line.itemIds });

/** What the page shows, from the list and its merged form; checked and open items never share a section */
export function shoppingSections(list: ShoppingList | null, merged: MergedList, mode: ShoppingMode): ShoppingSections {
  const manual = merged.manual.filter((line) => !line.checked);
  const checkedManual = merged.manual.filter((line) => line.checked).map(rowOfLine);
  if (mode === "merged") {
    return {
      manual,
      recipes: [],
      lines: merged.lines.filter((line) => !line.checked),
      checked: [...merged.lines.filter((line) => line.checked).map(rowOfLine), ...checkedManual],
    };
  }
  const { active, checked } = splitGroups(list?.recipes ?? []);
  const checkedItems = checked.flatMap((group) =>
    group.items.map((item): CheckedRow => ({
      key: item.id,
      name: item.name,
      amount: scaledAmount(item, group.amountMultiplier),
      unit: item.unit,
      manual: false,
      converted: false,
      adjusted: isAdjusted(item, group.amountMultiplier),
      itemIds: [item.id],
    }))
  );
  return { manual, recipes: active, lines: [], checked: [...checkedItems, ...checkedManual] };
}

/** "from 2 recipes: Plum cake, Banana bread" needs the distinct recipe titles of a merged line */
export function lineRecipeTitles(line: MergedLine): string[] {
  return [...new Set(line.parts.map((part) => part.recipeTitle).filter((title): title is string => title !== null))];
}
