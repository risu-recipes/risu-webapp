import type { MealPlanInfo } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { Settings } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

interface PlanHeaderProps {
  plan: MealPlanInfo | undefined;
}

/** The page title, named after the household when the plan is shared, and the gear that opens the plan's settings. */
export const PlanHeader: FC<PlanHeaderProps> = ({ plan }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <div className="flex items-center justify-between gap-2 px-1">
      <h1 className="page-title truncate">{plan?.household ? t("householdTitle", { name: plan.household.name }) : t("title")}</h1>
      <Link to="/meal-plan/settings" aria-label={t("settings.title")} className={buttonVariants({ isIconOnly: true, variant: "ghost" })}>
        <Settings />
      </Link>
    </div>
  );
};
