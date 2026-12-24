import type { MealPlanSuggestion } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button, Chip, Skeleton } from "@heroui/react";
import { Info } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PhotoRowsLoading } from "../../../components/loading/photoRowsLoading";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { useCategories } from "../../../hooks/useCategories";
import { useFoodIndex } from "../../../hooks/useFoodIndex";
import { andList, foodInText, foodsOf } from "../../../utils/foods/foodText";
import { withCategories } from "../../../utils/recipeUtils/recipeCategories";
import { weekdayShort } from "../utils/planDates";

/** How many shared foods a row names */
const foodsShown = 3;

interface UseUpSuggestionsProps {
  /** Undefined while they load */
  suggestions: readonly MealPlanSuggestion[] | undefined;
  /** Hidden while searching, but kept, so clearing the search shows them again at once */
  isHidden: boolean;
  isPending: boolean;
  onPick: (recipeId: string) => void;
}

/**
 * "Uses what you're buying": up to three recipes that share fresh foods with the days before; nothing when there are
 * none. While they load a placeholder of a fixed height holds their place, so the list below does not jump.
 */
export const UseUpSuggestions: FC<UseUpSuggestionsProps> = ({ suggestions, isHidden, isPending, onPick }) => {
  const { t } = useTranslation("mealPlan");
  const categories = useCategories();
  const [showsHint, setShowsHint] = useState(false);
  if (suggestions === undefined) {
    return (
      <div className="use-up-loading" hidden={isHidden}>
        <Skeleton className="mx-1 h-3 w-1/3 rounded-control" />
        <PhotoRowsLoading count={3} />
      </div>
    );
  }
  if (suggestions.length === 0) return null;

  return (
    <section className="flex flex-col gap-1" hidden={isHidden}>
      <div className="flex items-center justify-between gap-1">
        <h3 className="section-label px-1">{t("picker.suggestions")}</h3>
        <Button isIconOnly size="sm" variant="ghost" aria-label={t("picker.suggestionsHelp")} aria-expanded={showsHint} onPress={() => setShowsHint((shows) => !shows)}>
          <Info />
        </Button>
      </div>
      {showsHint && <p className="hint px-1">{t("picker.suggestionsHint")}</p>}
      <ul className="flex flex-col" aria-label={t("picker.suggestions")}>
        {suggestions.map((suggestion, index) => {
          const recipe = withCategories(categories)(suggestion.recipe);
          return (
            <li key={recipe.id} className="list-row">
              <Button variant="ghost" fullWidth isDisabled={isPending} className="picker-row" onPress={() => onPick(recipe.id)}>
                <RecipePhoto recipe={recipe} categories={recipe.categories} className="rounded-control size-10 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="row-title block truncate">{recipe.title}</span>
                  <SharesLine suggestion={suggestion} />
                </span>
                {suggestion.toBuy > 0 && (
                  <Chip size="sm" variant="soft" color={index === 0 ? "success" : "default"} className="use-up-to-buy shrink-0">
                    {t("picker.toBuy", { count: suggestion.toBuy })}
                  </Chip>
                )}
              </Button>
            </li>
          );
        })}
      </ul>
      <h3 className="section-label mt-2 px-1">{t("picker.all")}</h3>
    </section>
  );
};

/** "Shares cream, parsley with Thu" */
const SharesLine: FC<{ suggestion: MealPlanSuggestion }> = ({ suggestion }) => {
  const { t, i18n } = useTranslation("mealPlan");
  const { foods } = useFoodIndex();
  const names = foodsOf(foods?.byId, suggestion.shared.slice(0, foodsShown)).map((food) => foodInText(food, i18n.language));
  if (names.length === 0) return null;
  return <span className="use-up-shares">{t("picker.shares", { foods: andList(names), days: andList(suggestion.days.map(weekdayShort)) })}</span>;
};
