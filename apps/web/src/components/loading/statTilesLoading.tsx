import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

interface StatTilesLoadingProps {
  /** How many placeholder tiles */
  count?: number;
}

/** Placeholder tiles for the admin overview's numbers. */
export const StatTilesLoading: FC<StatTilesLoadingProps> = ({ count = 4 }) => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="grid grid-cols-2 gap-3">
      {placeholderIds(count).map((id) => (
        <Card key={id} className="gap-1">
          <Skeleton className="h-4 w-1/2 rounded-control" />
          <Skeleton className="h-9 w-2/3 rounded-control" />
        </Card>
      ))}
    </div>
  );
};
