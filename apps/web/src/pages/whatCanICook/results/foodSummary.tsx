import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { foodChipName, foodInText } from "@/utils/foods/foodText";
import { commaList } from "@/utils/lists";

/** The picked foods in one line: "Eggs, spinach, feta" */
export const FoodSummary: FC<{ foods: FoodNameEntry[] }> = ({ foods }) => {
  const { i18n } = useTranslation();
  const names = foods.map((food, index) => (index === 0 ? foodChipName : foodInText)(food, i18n.language));
  return <span className="find-summary__text">{commaList(names)}</span>;
};
