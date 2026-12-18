import type { ShoppingMode } from "./utils/shoppingSections";
import { useCallback, useState } from "react";

export const SHOPPING_MODE_KEY = "shoppingMode";

function storedMode(): ShoppingMode {
  try {
    return localStorage.getItem(SHOPPING_MODE_KEY) === "merged" ? "merged" : "recipes";
  } catch {
    return "recipes";
  }
}

/** Whether the list shows one group per recipe or one line per ingredient; the choice stays on this device */
export function useShoppingMode() {
  const [mode, setMode] = useState<ShoppingMode>(storedMode);
  const changeMode = useCallback((next: ShoppingMode) => {
    setMode(next);
    try {
      localStorage.setItem(SHOPPING_MODE_KEY, next);
    } catch {
      // The choice then lasts until the page closes
    }
  }, []);
  return { mode, setMode: changeMode };
}
