import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { NotebookPen, TriangleAlert } from "lucide-react";
import { EntryPhoto } from "../entryPhoto/entryPhoto";

/** Decoration: the title is always beside it */
export const EntryPicture: FC<{ entry: MealPlanEntry }> = ({ entry }) =>
  entry.recipe && entry.recipeId ? (
    <span className="contents" aria-hidden>
      <EntryPhoto recipe={{ ...entry.recipe, id: entry.recipeId, title: entry.title }} className="rounded-control size-10" />
    </span>
  ) : (
    <span className="tint-tile" aria-hidden>
      {entry.recipeId ? <TriangleAlert /> : <NotebookPen />}
    </span>
  );
