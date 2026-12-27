import type { FC, PropsWithChildren } from "react";
import type { ShoppingListState } from "../hooks/useShoppingListState";
import { createContext, use } from "react";
import { useShoppingListState } from "../hooks/useShoppingListState";

const ShoppingListContext = createContext<ShoppingListState | null>(null);

export const ShoppingListProvider: FC<PropsWithChildren> = ({ children }) => (
  <ShoppingListContext value={useShoppingListState()}>{children}</ShoppingListContext>
);

export function useShoppingList(): ShoppingListState {
  const state = use(ShoppingListContext);
  if (!state) {
    throw new Error("useShoppingList must be used within a ShoppingListProvider");
  }
  return state;
}
