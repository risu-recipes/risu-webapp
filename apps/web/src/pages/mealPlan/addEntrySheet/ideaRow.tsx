import type { MealPlanMatch, MealPlanSuggestion } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { PickedRecipe } from "../useEntryActions";
import { Chip } from "@heroui/react";
import { isCommunityRecipe } from "@risu/shared/community";
import { useTranslation } from "react-i18next";
import { useFoodIndex } from "@/hooks/useFoodIndex";
import { weekdayShort } from "@/utils/dates/dayLabels";
import { foodInText, foodsOf } from "@/utils/foods/foodText";
import { andList } from "@/utils/lists";
import { PickerFacts } from "./pickerFacts";
import { PickerRow } from "./pickerRow";

const foodsShown = 3;

interface IdeaRowProps {
  idea: MealPlanMatch;
  /** The first of the recipes that use something up: what is left to buy stands out */
  isBest: boolean;
  isPending: boolean;
  onPick: (picked: PickedRecipe) => void;
}

/** A recipe from elsewhere always says where it is from, so nobody takes it for one of theirs */
export const IdeaRow: FC<IdeaRowProps> = ({ idea: { recipe, useUp }, isBest, isPending, onPick }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <PickerRow
      recipe={recipe}
      isDisabled={isPending}
      onPick={onPick}
      line={useUp && !isCommunityRecipe(recipe) ? <SharesLine useUp={useUp} /> : <PickerFacts recipe={recipe} />}
      chip={useUp && useUp.toBuy > 0 && (
        <Chip size="sm" variant="soft" color={isBest ? "success" : "default"} className="use-up-to-buy shrink-0">
          {t("picker.toBuy", { count: useUp.toBuy })}
        </Chip>
      )}
    />
  );
};

const SharesLine: FC<{ useUp: Omit<MealPlanSuggestion, "recipe"> }> = ({ useUp }) => {
  const { t, i18n } = useTranslation("mealPlan");
  const { foods } = useFoodIndex();
  const names = foodsOf(foods?.byId, useUp.shared.slice(0, foodsShown)).map((food) => foodInText(food, i18n.language));
  if (names.length === 0) return null;
  return <span className="use-up-shares">{t("picker.shares", { foods: andList(names), days: andList(useUp.days.map(weekdayShort)) })}</span>;
};
