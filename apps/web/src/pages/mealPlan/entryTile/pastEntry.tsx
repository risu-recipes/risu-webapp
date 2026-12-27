import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Link } from "react-router";
import { EntryPicture } from "./entryPicture";
import { EntryText } from "./entryText";

/** A meal of a past day: it leads to its recipe, and cannot be changed any more. */
export const PastEntry: FC<{ entry: MealPlanEntry }> = ({ entry }) => {
  const content = (
    <>
      <EntryPicture entry={entry} />
      <EntryText entry={entry} />
    </>
  );
  const layout = "flex min-w-0 flex-1 items-center gap-3";
  return entry.recipe && entry.recipeId ? <Link to={`/recipe/${entry.recipeId}`} className={layout}>{content}</Link> : <div className={layout}>{content}</div>;
};
