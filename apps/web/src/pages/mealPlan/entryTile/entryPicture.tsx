import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { NotebookPen, TriangleAlert } from "lucide-react";
import { EntryPhoto } from "../entryPhoto/entryPhoto";
import { entryRecipeOf } from "../utils/entryRecipe";

/** Decoration: the title is always beside it */
export const EntryPicture: FC<{ entry: MealPlanEntry }> = ({ entry }) => {
  const shown = entryRecipeOf(entry);
  return shown ? (
    <span className="contents" aria-hidden>
      <EntryPhoto recipe={shown.recipe} className="rounded-control size-10" />
    </span>
  ) : (
    <span className="tint-tile" aria-hidden>
      {entry.recipeId ? <TriangleAlert /> : <NotebookPen />}
    </span>
  );
};
