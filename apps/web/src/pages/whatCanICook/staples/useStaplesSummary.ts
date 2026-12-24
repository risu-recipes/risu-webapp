import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import type { Staples } from "@risu/shared/foods/pantry";
import { foodNameIn } from "@risu/shared/foods/search";
import { useTranslation } from "react-i18next";
import { foodInText, foodsOf } from "@/utils/foods/foodText";
import { andList, commaList } from "@/utils/lists";

/** How many foods are named before "and 3 more" */
const named = 3;

/** What is in the pantry basics in one line, "Salt, black pepper, olive oil and 3 more"; undefined while they load */
export function useStaplesSummary(foods: FoodIndex<FoodNameEntry> | null, staples: Staples | undefined): string | undefined {
  const { t, i18n } = useTranslation("home");
  if (!foods || !staples) return undefined;
  const names = foodsOf(foods.byId, staples.foodIds).map((food, index) => (index === 0 ? foodNameIn(food, i18n.language) : foodInText(food, i18n.language)));
  if (names.length === 0) return t("staples.empty");
  if (names.length <= named) return andList(names);
  return t("staples.summaryMore", { foods: commaList(names.slice(0, named)), count: names.length - named });
}
