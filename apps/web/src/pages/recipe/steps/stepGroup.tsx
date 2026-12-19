import type { FC } from "react";
import type { StepCategory } from "../../../models/recipe";
import { Step } from "./step/step";

interface StepGroupProps {
  stepCategory: StepCategory;
  /** Flat index of the group's first step. */
  offset: number;
}

export const StepGroup: FC<StepGroupProps> = ({ stepCategory, offset }) => {
  return (
    <div className="flex flex-col">
      {stepCategory.name && <h3 className="section-label mt-1 mb-2.5">{stepCategory.name}</h3>}
      {stepCategory.steps.map((step, index) => (
        <Step key={offset + index} step={step} index={offset + index} />
      ))}
    </div>
  );
};
