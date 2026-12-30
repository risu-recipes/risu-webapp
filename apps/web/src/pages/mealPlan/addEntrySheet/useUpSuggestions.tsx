import type { MealPlanSuggestion } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { PickedRecipe } from "../useEntryActions";
import { Button } from "@heroui/react";
import { Info } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { discoverRecipeKey } from "@/utils/recipeUtils/discoverRecipe";
import { IdeaRow } from "./ideaRow";

interface UseUpSuggestionsProps {
  suggestions: readonly MealPlanSuggestion[];
  isPending: boolean;
  onPick: (picked: PickedRecipe) => void;
}

/** Recipes sharing fresh foods with the days before */
export const UseUpSuggestions: FC<UseUpSuggestionsProps> = ({ suggestions, isPending, onPick }) => {
  const { t } = useTranslation("mealPlan");
  const [showsHint, setShowsHint] = useState(false);

  return (
    <section className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-1">
        <h3 className="section-label px-1">{t("picker.suggestions")}</h3>
        <Button isIconOnly size="sm" variant="ghost" aria-label={t("picker.suggestionsHelp")} aria-expanded={showsHint} onPress={() => setShowsHint((shows) => !shows)}>
          <Info />
        </Button>
      </div>
      {showsHint && <p className="hint px-1">{t("picker.suggestionsHint")}</p>}
      <ul className="flex flex-col" aria-label={t("picker.suggestions")}>
        {suggestions.map(({ recipe, ...useUp }, index) => (
          <IdeaRow key={discoverRecipeKey(recipe)} idea={{ recipe, useUp }} isBest={index === 0} isPending={isPending} onPick={onPick} />
        ))}
      </ul>
    </section>
  );
};
