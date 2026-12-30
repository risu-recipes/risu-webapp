import type { FC } from "react";
import type { SuggestedMeal, SuggestedPlan } from "@/utils/aiChat/aiPlan";
import { Button } from "@heroui/react";
import { isCommunityRecipe } from "@risu/shared/community";
import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useAuth } from "@/contexts/authContext";
import { slotLabel } from "@/pages/mealPlan/utils/planEntries";
import { nextOption, recipeOf } from "@/utils/aiChat/aiPlan";
import { dayLabel } from "@/utils/dates/dayLabels";
import { communityRecipePath } from "@/utils/recipeUtils/communityRecipe";
import { formatSetDuration } from "@/utils/recipeUtils/recipeFacts";

interface PlanMealRowProps {
  plan: SuggestedPlan;
  meal: SuggestedMeal;
  isDisabled: boolean;
  /** Without it the meals can no longer change */
  onSwap?: () => void;
}

export const PlanMealRow: FC<PlanMealRowProps> = ({ plan, meal, isDisabled, onSwap }) => {
  const { t } = useTranslation("ai");
  const viewerId = useAuth().user?.id;
  const recipe = recipeOf(meal);
  const slot = plan.slots.find(({ id }) => id === meal.slotId);
  const isElsewhere = isCommunityRecipe(recipe);
  const isUnsaved = isElsewhere || (recipe.visibility === "public" && recipe.owner.id !== viewerId && !recipe.saved);
  const facts = [formatSetDuration(recipe.totalTime), isUnsaved && t("chat.plan.sent.discover")].filter(Boolean).join(" · ");

  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <div className="hint w-14 shrink-0 font-semibold">
        <p>{dayLabel(meal.date)}</p>
        {slot && <p className="truncate">{slotLabel(slot)}</p>}
      </div>
      <div className="min-w-0 flex-1">
        <Link to={isElsewhere ? communityRecipePath(recipe.server.key, recipe.id) : `/recipe/${recipe.id}`} className="row-title block">{recipe.title}</Link>
        <p className="hint">
          {facts}
          {facts && meal.replaces && " · "}
          {meal.replaces && <span className="chat-plan-replaces">{t("chat.plan.replacing", { title: meal.replaces.title })}</span>}
        </p>
      </div>
      {onSwap && nextOption(plan, meal) !== null && (
        <Button isIconOnly size="sm" variant="ghost" aria-label={t("chat.plan.swap", { title: recipe.title })} isDisabled={isDisabled} onPress={onSwap}>
          <RefreshCw />
        </Button>
      )}
    </li>
  );
};
