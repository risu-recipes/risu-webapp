import type { FC } from "react";
import type { PlanView } from "../utils/planRange";
import { Button } from "@heroui/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { monthLabel, rangeLabel } from "@/utils/dates/dayLabels";
import { viewRange } from "../utils/planRange";

interface RangeNavProps {
  view: PlanView;
  anchor: string;
  today: string;
  /** False when the plan does not go back further (past days are hidden) */
  canGoBack: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
}

/** Arrows to the previous and next week or month around the range's name; the name leads back to today. */
export const RangeNav: FC<RangeNavProps> = ({ view, anchor, today, canGoBack, onPrevious, onNext, onToday }) => {
  const { t } = useTranslation("mealPlan");
  const { from, to } = viewRange(view, anchor);
  const label = view === "week" ? rangeLabel(from, to) : monthLabel(anchor, today);
  return (
    <div className="flex items-center gap-2">
      <Button isIconOnly variant="secondary" aria-label={t(`nav.previous.${view}`)} isDisabled={!canGoBack} onPress={onPrevious}>
        <ChevronLeft />
      </Button>
      <Button variant="ghost" className="section-title flex-1" aria-label={t("nav.jumpToToday", { range: label })} onPress={onToday}>
        {label}
      </Button>
      <Button isIconOnly variant="secondary" aria-label={t(`nav.next.${view}`)} onPress={onNext}>
        <ChevronRight />
      </Button>
    </div>
  );
};
