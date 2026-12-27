import type { Selection } from "./useSelection";
import { useLongPress } from "@/hooks/useLongPress";

/** Goes on the element around the list (needs class long-press-area); items need data-select-id */
export function useHoldToSelect({ isSelecting, toggle, start }: Pick<Selection<unknown>, "isSelecting" | "toggle" | "start">) {
  return useLongPress((target) => {
    const id = target.closest<HTMLElement>("[data-select-id]")?.dataset.selectId;
    if (id) (isSelecting ? toggle : start)(id);
  });
}
