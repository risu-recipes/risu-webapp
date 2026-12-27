import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

interface PlanLoadingProps {
  /** How many placeholder days */
  days?: number;
}

/** Placeholder day cards with their meal slots, in the shape of the meal plan's days. */
export const PlanLoading: FC<PlanLoadingProps> = ({ days = 3 }) => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="flex flex-col gap-3">
      {placeholderIds(days).map((dayId) => (
        <Card key={dayId} className="list-card">
          <div className="list-row min-h-11 px-3">
            <Skeleton className="h-4 w-16 rounded-control" />
          </div>
          {placeholderIds(3).map((slotId) => (
            <div key={slotId} className="list-row gap-3 px-3 py-1">
              <div className="plan-slot-label">
                <Skeleton className="h-3 w-14 rounded-control" />
              </div>
              <Skeleton className="h-10 flex-1 rounded-control" />
            </div>
          ))}
        </Card>
      ))}
    </div>
  );
};
