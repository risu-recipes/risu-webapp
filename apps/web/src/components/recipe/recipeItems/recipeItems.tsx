import type { FC, PropsWithChildren } from "react";
import type { RecipeView } from "@/hooks/useRecipeView";
import { CardGrid } from "@/components/lists/cardGrid/cardGrid";

export const RecipeItems: FC<PropsWithChildren<{ view: RecipeView }>> = ({ view, children }) => (view === "cards" ? <CardGrid>{children}</CardGrid> : <div className="recipe-rows">{children}</div>);
