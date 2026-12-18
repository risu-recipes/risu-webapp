import type { FC, PropsWithChildren } from "react";
import type { ShoppingListState } from "../hooks/useShoppingListState";
import { createContext, useContext } from "react";
import { useShoppingListState } from "../hooks/useShoppingListState";

const ShoppingListContext = createContext<ShoppingListState | null>(null);

/** The shopping list is loaded once for the whole app: the pages, the tab badge and the add button share it */
export const ShoppingListProvider: FC<PropsWithChildren> = ({ children }) => (
  <ShoppingListContext.Provider value={useShoppingListState()}>{children}</ShoppingListContext.Provider>
);

export function useShoppingList(): ShoppingListState {
  const state = useContext(ShoppingListContext);
  if (!state) {
    throw new Error("useShoppingList must be used within a ShoppingListProvider");
  }
  return state;
}
