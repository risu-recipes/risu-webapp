import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import type { FC, PropsWithChildren } from "react";
import { createContext, use, useMemo } from "react";
import { useAuth } from "../../../../contexts/authContext";
import { useFoodIndex } from "../../../../hooks/useFoodIndex";

interface FoodsContextValue {
  /** Null while the list loads, and when it could not be loaded: the names then stay plain text */
  foods: FoodIndex<FoodNameEntry> | null;
  /** Set when the list could not be loaded; the food sheet offers to try again */
  error: unknown;
  retry: () => void;
  /** The recipe's language, which names are matched and shown in */
  language: string;
  isAdmin: boolean;
}

const FoodsContext = createContext<FoodsContextValue>({ foods: null, error: undefined, retry: () => {}, language: "en", isAdmin: false });

/** Loads the food names once for the editor; linking never waits for it or fails the editor */
export const FoodsProvider: FC<PropsWithChildren<{ language: string }>> = ({ language, children }) => {
  const { foods, error, retry } = useFoodIndex();
  const { isAdmin } = useAuth();
  const value = useMemo(() => ({ foods, error, retry, language, isAdmin }), [foods, error, retry, language, isAdmin]);
  return <FoodsContext value={value}>{children}</FoodsContext>;
};

export function useFoods(): FoodsContextValue {
  return use(FoodsContext);
}
