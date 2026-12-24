import type { MealPlanMatches } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { IdeaRow } from "./ideaRow";
import { matchesShown } from "./useSlotIdeas";

interface FittingRecipesProps {
  fits: MealPlanMatches;
  isPending: boolean;
  isLoadingAll: boolean;
  onShowAll: () => void;
  onPick: (recipeId: string) => void;
}

/** "Fits your rules": the recipes the slot's rules allow, the first few until "Show all". */
export const FittingRecipes: FC<FittingRecipesProps> = ({ fits: { matches, total }, isPending, isLoadingAll, onShowAll, onPick }) => {
  const { t } = useTranslation("mealPlan");
  const listRef = useRef<HTMLUListElement>(null);
  const isShort = matches.length <= matchesShown;
  const wasShortRef = useRef(isShort);

  // The button is gone once all are shown: the focus goes on to the first row that is new, but stays where it is when
  // the whole list comes back with the "Recipe" tab
  useEffect(() => {
    if (wasShortRef.current && !isShort) listRef.current?.children[matchesShown]?.querySelector("button")?.focus({ preventScroll: true });
    wasShortRef.current = isShort;
  }, [isShort]);

  return (
    <section className="flex flex-col gap-1">
      <h3 className="section-label px-1">{t("picker.fits")}</h3>
      <ul ref={listRef} className="flex flex-col" aria-label={t("picker.fits")}>
        {matches.map((match, index) => (
          <IdeaRow key={match.recipe.id} idea={match} isBest={index === 0} isPending={isPending} onPick={onPick} />
        ))}
      </ul>
      {isShort && total > matches.length && (
        <Button variant="ghost" className="-ms-3 self-start" isPending={isLoadingAll} onPress={onShowAll}>
          {t("picker.showAll", { count: total })}
        </Button>
      )}
    </section>
  );
};
