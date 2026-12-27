import type { MealPlanInfo } from "@risu/shared/mealPlan";
import type { PlanView } from "@risu/shared/user";
import type { FC } from "react";
import { Button, buttonVariants } from "@heroui/react";
import { CalendarDays, Rows3, Settings } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

interface PlanHeaderProps {
  plan: MealPlanInfo | undefined;
  view: PlanView;
  onViewChange: (view: PlanView) => void;
}

/** The page title, named after the household when the plan is shared, the button that switches between the list of days and the month, and the gear that opens the plan's settings. */
export const PlanHeader: FC<PlanHeaderProps> = ({ plan, view, onViewChange }) => {
  const { t } = useTranslation("mealPlan");
  const other = view === "week" ? "month" : "week";
  return (
    <div className="flex items-center gap-1 px-1">
      <h1 className="page-title min-w-0 flex-1 truncate">{plan?.household ? t("householdTitle", { name: plan.household.name }) : t("title")}</h1>
      <Button isIconOnly variant="ghost" aria-label={t(`view.show.${other}`)} onPress={() => onViewChange(other)}>
        {other === "month" ? <CalendarDays /> : <Rows3 />}
      </Button>
      <Link to="/meal-plan/settings" aria-label={t("settings.title")} className={buttonVariants({ isIconOnly: true, variant: "ghost" })}>
        <Settings />
      </Link>
    </div>
  );
};
