import type { ShoppingList, ShoppingRecipeGroup } from "@risu/shared/shopping";
import type { AisleLines, MergedAmount, MergedLine, MergedList } from "@risu/shared/shoppingMerge";
import { isAdjusted, linesByAisle, scaledAmount } from "@risu/shared/shoppingMerge";
import { splitGroups } from "@/utils/shopping/shoppingListUtils";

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
  /** Amounts in units that do not add up with `amount` (merged lines) */
  more: MergedAmount[];
  itemIds: string[];
}

export interface ShoppingSections {
  /** Open manual items, one line each, in their own group (the recipes view) */
  manual: MergedLine[];
  /** Open groups per recipe (the recipes view) */
  recipes: ShoppingRecipeGroup[];
  /** Open merged lines by aisle, the manual items among them (the merged view) */
  aisles: AisleLines[];
  checked: CheckedRow[];
}

const rowOfLine = (line: MergedLine): CheckedRow => ({
  key: line.key,
  name: line.name,
  amount: line.amount,
  unit: line.unit,
  manual: line.manual,
  converted: line.converted,
  adjusted: false,
  more: line.more,
  itemIds: line.itemIds,
});

/** What the page shows, from the list and its merged form; checked and open items never share a section */
export function shoppingSections(list: ShoppingList | null, merged: MergedList, mode: ShoppingMode): ShoppingSections {
  const manual = merged.manual.filter((line) => !line.checked);
  const checkedManual = merged.manual.filter((line) => line.checked).map(rowOfLine);
  if (mode === "merged") {
    return {
      manual: [],
      recipes: [],
      aisles: linesByAisle([...merged.lines.filter((line) => !line.checked), ...manual]),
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
      more: [],
      itemIds: [item.id],
    }))
  );
  return { manual, recipes: active, aisles: [], checked: [...checkedItems, ...checkedManual] };
}

/** "from Plum cake, Banana bread" needs the distinct recipe titles of a merged line */
export function lineRecipeTitles(line: MergedLine): string[] {
  return [...new Set(line.parts.map((part) => part.recipeTitle).filter((title): title is string => title !== null))];
}
