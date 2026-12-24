import type { FC } from "react";
import type { RecipeView } from "@/hooks/useRecipeView";
import { CardGridLoading } from "@/components/lists/cardGrid/cardGridLoading";
import { ResultRowsLoading } from "@/components/loading/resultRowsLoading";

/** Placeholders for `RecipeItems`, enough to fill the first screen */
export const RecipeItemsLoading: FC<{ view: RecipeView }> = ({ view }) => (view === "cards" ? <CardGridLoading count={12} /> : <ResultRowsLoading count={12} lines={1} className="recipe-rows" />);
