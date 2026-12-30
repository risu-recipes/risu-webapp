import type { FC } from "react";
import { ServingsField } from "@/components/fields/servingsField/servingsField";
import { scalingOf } from "@/utils/recipeUtils/ingredientAmount";

interface PlannedAmountFieldProps {
  label: string;
  /** 0 when the recipe gives none: the field then holds how often its amounts are taken */
  recipeServings: number;
  servings: number;
  onChange: (servings: number) => void;
}

export const PlannedAmountField: FC<PlannedAmountFieldProps> = ({ label, recipeServings, servings, onChange }) => {
  const { isFactor, minValue, step } = scalingOf({ amount: recipeServings });
  return <ServingsField label={label} servings={servings} onChange={onChange} prefix={isFactor ? "×" : undefined} minValue={minValue} step={step} />;
};
