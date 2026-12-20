import type { FC } from "react";
import { Button } from "@heroui/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { monthLabel } from "../../mealPlan/utils/planDates";
import { monthAnchor } from "./cookingDays";

interface MonthNavProps {
  month: string;
  today: string;
  canGoNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onThisMonth: () => void;
}

/** Arrows to the previous and next month around the month's name, which leads back to this month. There are no months ahead. */
export const MonthNav: FC<MonthNavProps> = ({ month, today, canGoNext, onPrevious, onNext, onThisMonth }) => {
  const { t } = useTranslation("settings");
  const label = monthLabel(monthAnchor(month), today);
  return (
    <div className="flex items-center gap-2">
      <Button isIconOnly variant="secondary" aria-label={t("cookingHistory.previousMonth")} onPress={onPrevious}>
        <ChevronLeft />
      </Button>
      <Button variant="ghost" className="section-title flex-1" aria-label={t("cookingHistory.jumpToThisMonth", { month: label })} onPress={onThisMonth}>
        {label}
      </Button>
      <Button isIconOnly variant="secondary" aria-label={t("cookingHistory.nextMonth")} isDisabled={!canGoNext} onPress={onNext}>
        <ChevronRight />
      </Button>
    </div>
  );
};
