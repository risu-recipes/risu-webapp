import type { FC } from "react";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { getGroupOffsets } from "../../../utils/recipeUtils/stepUtils";
import { StepGroup } from "./stepGroup";

export const Steps: FC = () => {
  const { recipe } = useRecipePage();
  const { stepCategories } = recipe;
  const offsets = getGroupOffsets(stepCategories);

  return (
    <div className="flex flex-col">
      {stepCategories.map((stepCategory, index) => (
        <StepGroup
          // Groups have no id, and unnamed groups share the name "": the first step's id tells them apart
          key={stepCategory.steps[0]?.id ?? `empty-${stepCategory.name}`}
          stepCategory={stepCategory}
          offset={offsets[index]}
        />
      ))}
    </div>
  );
};
