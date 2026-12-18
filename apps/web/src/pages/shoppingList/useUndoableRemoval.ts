import type { ShoppingRemoved } from "@risu/shared/shopping";
import { toast } from "@heroui/react";
import { useCallback } from "react";
import { i18n } from "../../i18n/i18n";

const undoTimeout = 6000;

/** Whether a removal took anything out (clearing an empty list does not) */
export function isEmptyRemoval(removed: ShoppingRemoved): boolean {
  return removed.recipes.length === 0 && removed.items.length === 0;
}

/**
 * Tells a removal in a toast with an Undo button that puts it back. Every removal gets its own toast,
 * so removing several things in a row can be undone one by one, in any order.
 */
export function useUndoableRemoval(restore: (removed: ShoppingRemoved) => Promise<boolean>) {
  return useCallback(
    /** `removal` answers what was taken out, or null when removing failed (nothing is shown then) */
    async (removal: Promise<ShoppingRemoved | null>, message: string) => {
      const removed = await removal;
      if (!removed || isEmptyRemoval(removed)) return;
      const id = toast(message, {
        timeout: undoTimeout,
        actionProps: {
          children: i18n.t("shopping:undo"),
          variant: "ghost",
          onPress: () => {
            toast.close(id);
            void restore(removed);
          },
        },
      });
    },
    [restore]
  );
}
