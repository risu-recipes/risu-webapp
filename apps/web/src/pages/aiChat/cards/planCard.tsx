import type { FC } from "react";
import type { SuggestedPlan } from "@/utils/aiChat/aiPlan";
import { Button, buttonVariants, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { swapInPlan, useChat } from "@/utils/aiChat/chatStore";
import { PlanMealRow } from "./planMealRow";
import { useAddMeals } from "./useAddMeals";

interface PlanCardProps {
  messageId: string;
  plan: SuggestedPlan;
  /** A later card has the meals too */
  isOutdated: boolean;
}

export const PlanCard: FC<PlanCardProps> = ({ messageId, plan, isOutdated }) => {
  const { t } = useTranslation("ai");
  const { isPending, add } = useAddMeals(messageId);
  // The next answer may change the meals
  const isBusy = useChat().waiting !== null || isPending;
  const isOpen = !plan.isAdded && !isOutdated;
  const { meals, unfilled } = plan;

  return (
    <Card className="gap-0 p-0">
      <ul className="divide-separator divide-y">
        {meals.map((meal) => (
          <PlanMealRow key={`${meal.date}|${meal.slotId}`} plan={plan} meal={meal} isDisabled={isBusy} onSwap={isOpen ? () => swapInPlan(messageId, meal) : undefined} />
        ))}
      </ul>
      {unfilled > 0 && <p className="hint border-separator border-t px-4 py-3">{t("chat.plan.unfilled", { count: unfilled })}</p>}
      {plan.isAdded && <div className="flex p-3"><Link to="/meal-plan" className={buttonVariants({ variant: "secondary", className: "flex-1" })}>{t("chat.plan.open")}</Link></div>}
      {isOpen && <div className="p-3"><Button variant="primary" fullWidth isPending={isPending} isDisabled={isBusy} onPress={() => void add(plan)}>{t("chat.plan.add", { count: meals.length })}</Button></div>}
    </Card>
  );
};
