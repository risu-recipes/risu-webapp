import type { FC } from "react";

interface StepNumberProps {
  step: number;
  className?: string;
}

export const StepNumber: FC<StepNumberProps> = ({ step, className }) => (
  <span className={`step-number ${className ?? ""}`}>{step}</span>
);
