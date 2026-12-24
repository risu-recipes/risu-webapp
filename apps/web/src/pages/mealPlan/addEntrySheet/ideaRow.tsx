import type { MealPlanMatch, MealPlanSuggestion } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button, Chip } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { useCategories } from "../../../hooks/useCategories";
import { useFoodIndex } from "../../../hooks/useFoodIndex";
import { andList, foodInText, foodsOf } from "../../../utils/foods/foodText";
import { withCategories } from "../../../utils/recipeUtils/recipeCategories";
import { getTotalTime } from "../../../utils/recipeUtils/recipeHelpers";
import { formatSetDuration } from "../../../utils/recipeUtils/recipeLabels";
import { weekdayShort } from "../utils/planDates";

/** How many shared foods a row names */
const foodsShown = 3;

interface IdeaRowProps {
  idea: MealPlanMatch;
  /** The first of the recipes that use something up: what is left to buy stands out */
  isBest: boolean;
  isPending: boolean;
  onPick: (recipeId: string) => void;
}

/** A recipe offered for the slot, with what it shares with the days before and what is left to buy, or its time. */
export const IdeaRow: FC<IdeaRowProps> = ({ idea: { recipe: summary, useUp }, isBest, isPending, onPick }) => {
  const { t } = useTranslation("mealPlan");
  const recipe = withCategories(useCategories())(summary);
  return (
    <li className="list-row">
      <Button variant="ghost" fullWidth isDisabled={isPending} className="picker-row" onPress={() => onPick(recipe.id)}>
        <RecipePhoto recipe={recipe} categories={recipe.categories} className="rounded-control size-10 shrink-0" />
        {/* On a narrow phone the chip goes below the text, so the title keeps the whole width */}
        <span className="flex min-w-0 flex-1 items-center gap-3 max-[359px]:flex-col max-[359px]:items-start max-[359px]:gap-1">
          <span className="min-w-0 flex-1 max-[359px]:w-full">
            <span className="row-title block truncate">{recipe.title}</span>
            {useUp ? <SharesLine useUp={useUp} /> : <span className="hint block">{formatSetDuration(getTotalTime(recipe))}</span>}
          </span>
          {useUp && useUp.toBuy > 0 && (
            <Chip size="sm" variant="soft" color={isBest ? "success" : "default"} className="use-up-to-buy shrink-0">
              {t("picker.toBuy", { count: useUp.toBuy })}
            </Chip>
          )}
        </span>
      </Button>
    </li>
  );
};

/** "Shares cream, parsley with Thu" */
const SharesLine: FC<{ useUp: Omit<MealPlanSuggestion, "recipe"> }> = ({ useUp }) => {
  const { t, i18n } = useTranslation("mealPlan");
  const { foods } = useFoodIndex();
  const names = foodsOf(foods?.byId, useUp.shared.slice(0, foodsShown)).map((food) => foodInText(food, i18n.language));
  if (names.length === 0) return null;
  return <span className="use-up-shares">{t("picker.shares", { foods: andList(names), days: andList(useUp.days.map(weekdayShort)) })}</span>;
};
