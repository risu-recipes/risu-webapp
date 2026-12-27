import type { ShoppingList, ShoppingRecipeGroup } from "@risu/shared/shopping";
import type { MergedLine } from "@risu/shared/shoppingMerge";
import { useState } from "react";

/** Kept by the page, not the row: a tick by someone else moves the row and must not drop the sheet */
export function useListSheets(list: ShoppingList | null) {
  const [item, setItem] = useState<MergedLine | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [isGroupOpen, setIsGroupOpen] = useState(false);
  return {
    /** The item as it was when its sheet opened */
    item,
    openItem: setItem,
    closeItem: () => setItem(null),
    /** The recipe as it is now; stays while its sheet slides out */
    group: list?.recipes.find((group) => group.id === groupId),
    isGroupOpen,
    setIsGroupOpen,
    openGroup: (group: ShoppingRecipeGroup) => {
      setGroupId(group.id);
      setIsGroupOpen(true);
    },
  };
}
