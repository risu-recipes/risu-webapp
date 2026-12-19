import type { ManualItemInput } from "../../../api/shoppingList";
import { amountText } from "./amountText";
import { parseManualItem } from "./manualItem";

/** The text of an item as it is typed to add it ("2 l Milk"), to edit it in the same form */
export function manualItemText(item: ManualItemInput): string {
  return [amountText({ ...item, manual: true }, "original"), item.name].filter(Boolean).join(" ");
}

/** What saving the edited text changes; null when it is empty or the item stays as it is */
export function manualItemChange(item: ManualItemInput, text: string): ManualItemInput | null {
  const next = parseManualItem(text);
  if (!next || text.trim() === manualItemText(item)) return null;
  return next;
}
