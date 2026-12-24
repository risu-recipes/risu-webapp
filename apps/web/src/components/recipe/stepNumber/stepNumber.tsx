import type { FC } from "react";

interface StepNumberProps {
  step: number;
  className?: string;
}

/** Numbered circle that marks a step. */
export const StepNumber: FC<StepNumberProps> = ({ step, className }) => (
  <span className={`step-number ${className ?? ""}`}>{step}</span>
);
