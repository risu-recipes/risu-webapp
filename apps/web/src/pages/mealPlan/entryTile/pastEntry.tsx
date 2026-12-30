import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Link } from "react-router";
import { entryRecipeOf } from "../utils/entryRecipe";
import { EntryPicture } from "./entryPicture";
import { EntryText } from "./entryText";

export const PastEntry: FC<{ entry: MealPlanEntry }> = ({ entry }) => {
  const shown = entryRecipeOf(entry);
  const content = (
    <>
      <EntryPicture entry={entry} />
      <EntryText entry={entry} />
    </>
  );
  const layout = "flex min-w-0 flex-1 items-center gap-3";
  return shown ? <Link to={shown.path} className={layout}>{content}</Link> : <div className={layout}>{content}</div>;
};
