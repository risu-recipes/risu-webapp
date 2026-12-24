import type { ShoppingMode } from "./utils/shoppingSections";
import { useCallback, useState } from "react";
import { readText, writeText } from "@/utils/deviceStorage";

export const SHOPPING_MODE_KEY = "risu.shoppingMode";

const storedMode = (): ShoppingMode => (readText(SHOPPING_MODE_KEY) === "merged" ? "merged" : "recipes");

/** Whether the list shows one group per recipe or one line per ingredient; the choice stays on this device */
export function useShoppingMode() {
  const [mode, setMode] = useState<ShoppingMode>(storedMode);
  const changeMode = useCallback((next: ShoppingMode) => {
    setMode(next);
    writeText(SHOPPING_MODE_KEY, next);
  }, []);
  return { mode, setMode: changeMode };
}
