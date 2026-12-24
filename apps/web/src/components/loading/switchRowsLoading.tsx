import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

const LABEL_WIDTHS = ["w-2/5", "w-1/3", "w-1/2", "w-2/5"];

interface SwitchRowsLoadingProps {
  /** How many placeholder rows */
  count?: number;
}

/**
 * The notification settings while they load: a card with the one "Emails" switch, then a card of rows with a label
 * and two switches under the column headers.
 */
export const SwitchRowsLoading: FC<SwitchRowsLoadingProps> = ({ count = 4 }) => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="flex flex-col gap-6">
      <Card className="list-card">
        <div className="list-row justify-between px-4 py-3">
          <Skeleton className="h-3.5 w-1/4 rounded-control" />
          <Skeleton className="h-5 w-10 rounded-control" />
        </div>
      </Card>
      <Card className="list-card">
        <div className="channel-row channel-row--head">
          <span />
          <Skeleton className="h-2.5 w-8 rounded-control" />
          <Skeleton className="h-2.5 w-8 rounded-control" />
        </div>
        {placeholderIds(count).map((id, index) => (
          <div key={id} className="channel-row">
            <Skeleton className={`h-3.5 rounded-control ${LABEL_WIDTHS[index % LABEL_WIDTHS.length]}`} />
            <Skeleton className="h-5 w-10 rounded-control" />
            <Skeleton className="h-5 w-10 rounded-control" />
          </div>
        ))}
      </Card>
    </div>
  );
};
