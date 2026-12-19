import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

const LABEL_WIDTHS = ["w-2/5", "w-1/3", "w-1/2", "w-2/5"];

interface SwitchRowsLoadingProps {
  /** How many placeholder rows */
  count?: number;
}

/** Placeholder rows of switches with a label and a one line description, in a list card (the notification settings). */
export const SwitchRowsLoading: FC<SwitchRowsLoadingProps> = ({ count = 5 }) => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")}>
      <Card className="list-card">
        {placeholderIds(count).map((id, index) => (
          <div key={id} className="list-row flex-col items-stretch gap-1 px-4 py-3">
            <div className="flex h-5 items-center justify-between gap-3">
              <Skeleton className={`h-3.5 rounded-control ${LABEL_WIDTHS[index % LABEL_WIDTHS.length]}`} />
              <Skeleton className="h-5 w-8 rounded-full" />
            </div>
            <div className="flex h-4 items-center">
              <Skeleton className="h-2.5 w-3/5 rounded-control" />
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
};
