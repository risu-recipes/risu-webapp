import type { FC, ReactNode } from "react";

interface NutritionRowProps {
  label: ReactNode;
  detail?: ReactNode;
  value: ReactNode;
  isTotal?: boolean;
}

export const NutritionRow: FC<NutritionRowProps> = ({ label, detail, value, isTotal }) => (
  <li data-total={isTotal || undefined}>
    <span className="flex min-w-0 flex-col">
      {label}
      {detail && <span className="hint text-xs">{detail}</span>}
    </span>
    <span className="nutrition-rows__value">{value}</span>
  </li>
);
