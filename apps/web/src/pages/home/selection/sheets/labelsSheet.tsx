import type { FC } from "react";
import type { TickSheetProps } from "@/components/recipe/recipeBatch/tickSheet/tickSheet";
import type { RecipeOverview } from "@/models/recipe";
import { TickSheet } from "@/components/recipe/recipeBatch/tickSheet/tickSheet";
import { useLabels } from "@/hooks/useLabels";
import { labelVisual } from "@/utils/recipeUtils/labelVisual";
import { sortLabels } from "@/utils/recipeUtils/sortLabels";
import { idsOf } from "../selectionParts";

type LabelsSheetProps = Pick<TickSheetProps, "isPending" | "onApply" | "onCancel"> & { recipes: RecipeOverview[] };

/** The viewer's own labels on the selected recipes */
export const LabelsSheet: FC<LabelsSheetProps> = ({ recipes, ...sheet }) => {
  const { labels } = useLabels();
  const options = sortLabels(labels).map((label) => {
    const visual = labelVisual(label.icon);
    return {
      id: label.id,
      name: label.text,
      icon: <span className="tick-icon" data-tint={label.color} aria-hidden><visual.icon /></span>,
      holders: idsOf(recipes.filter((recipe) => recipe.labelIds.includes(label.id))),
    };
  });
  return <TickSheet options={options} recipeIds={idsOf(recipes)} {...sheet} />;
};
