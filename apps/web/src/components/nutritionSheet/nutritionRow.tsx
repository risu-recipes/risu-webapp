import type { FC, ReactNode } from "react";

interface NutritionRowProps {
  label: ReactNode;
  /** A small line under the label */
  detail?: ReactNode;
  value: ReactNode;
  /** The result of the rows above it */
  isTotal?: boolean;
}

/** One row of a `.nutrition-rows` list in "How these numbers work": what it is, and its value at the end */
export const NutritionRow: FC<NutritionRowProps> = ({ label, detail, value, isTotal }) => (
  <li data-total={isTotal || undefined}>
    <span className="flex min-w-0 flex-col">
      {label}
      {detail && <span className="hint text-xs">{detail}</span>}
    </span>
    <span className="nutrition-rows__value">{value}</span>
  </li>
);
