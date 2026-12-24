import type { Selection } from "./useSelection";
import { useLongPress } from "@/hooks/useLongPress";

/**
 * Holding an item selects it, and starts selecting when that is not on yet. Goes on the element around the list, which
 * needs the class `long-press-area` as well; each item names itself with `data-select-id`.
 */
export function useHoldToSelect({ isSelecting, toggle, start }: Pick<Selection<unknown>, "isSelecting" | "toggle" | "start">) {
  return useLongPress((target) => {
    const id = target.closest<HTMLElement>("[data-select-id]")?.dataset.selectId;
    if (id) (isSelecting ? toggle : start)(id);
  });
}
