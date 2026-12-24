import type { FC } from "react";
import type { FoodLink } from "./editorFoods";
import { foodNameIn } from "@risu/shared/foods/search";
import { useTranslation } from "react-i18next";
import { FoodAvatar } from "../../../../components/foodAvatar/foodAvatar";
import { linkedFoodOf } from "./editorFoods";
import { useFoods } from "./foodsContext";

/** The food an ingredient links to, before the chevron of its row: picture and name, or that there is none */
export const FoodValue: FC<{ link: FoodLink }> = ({ link }) => {
  const { t } = useTranslation("editor");
  const { language } = useFoods();
  const food = linkedFoodOf(link);
  if (!food) return <span className="row-value ms-auto">{link.kind === "none" ? t("food.noFood") : t("food.choose")}</span>;
  return (
    <span className="ms-auto flex min-w-0 items-center gap-2">
      <FoodAvatar key={food.id} food={food} className="size-6" />
      <span className="row-value">{foodNameIn(food, language)}</span>
    </span>
  );
};
