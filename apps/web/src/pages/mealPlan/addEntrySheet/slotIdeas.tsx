import type { FC } from "react";
import type { useSlotIdeas } from "./useSlotIdeas";
import { useTranslation } from "react-i18next";
import { FittingRecipes } from "./fittingRecipes";
import { UseUpSuggestions } from "./useUpSuggestions";

interface SlotIdeasProps {
  slotIdeas: ReturnType<typeof useSlotIdeas>;
  /** Hidden while searching, but kept, so clearing the search shows them again as they were */
  isHidden: boolean;
  isPending: boolean;
  onPick: (recipeId: string) => void;
}

/** What is offered for the slot, and the heading of all recipes that follow; nothing when there are no ideas. */
export const SlotIdeas: FC<SlotIdeasProps> = ({ slotIdeas: { ideas, isLoadingAll, loadAll }, isHidden, isPending, onPick }) => {
  const { t } = useTranslation("mealPlan");
  if (!ideas) return null;
  const { fits, suggestions } = ideas;
  if (fits.matches.length === 0 && suggestions.length === 0) return null;
  return (
    <div className="flex flex-col gap-3" hidden={isHidden}>
      {fits.matches.length > 0 && <FittingRecipes fits={fits} isPending={isPending} isLoadingAll={isLoadingAll} onShowAll={loadAll} onPick={onPick} />}
      {suggestions.length > 0 && <UseUpSuggestions suggestions={suggestions} isPending={isPending} onPick={onPick} />}
      <h3 className="section-label -mb-2 px-1">{t("picker.all")}</h3>
    </div>
  );
};
