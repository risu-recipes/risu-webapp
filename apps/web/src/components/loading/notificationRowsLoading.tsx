import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";
import { TextLine } from "./textLine";

const TEXT_WIDTHS = ["w-4/5", "w-3/5", "w-2/3", "w-1/2"];

interface NotificationRowsLoadingProps {
  /** How many placeholder rows */
  count?: number;
}

/** Placeholder rows of the notification list: unread dot, avatar, two lines of text with the time, and the delete button. */
export const NotificationRowsLoading: FC<NotificationRowsLoadingProps> = ({ count = 4 }) => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")}>
      <Card className="list-card">
        {placeholderIds(count).map((id, index) => (
          <div key={id} className="list-row items-start px-4 py-3.5">
            <div className="flex size-8 shrink-0 items-center justify-center">
              <Skeleton className="size-2.5 rounded-full" />
            </div>
            <Skeleton className="size-10 shrink-0 rounded-3xl" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div>
                <TextLine height="h-6" bar="h-4" width="w-full" />
                <TextLine height="h-6" bar="h-4" width={TEXT_WIDTHS[index % TEXT_WIDTHS.length]!} />
              </div>
              <TextLine width="w-1/4" />
            </div>
            <Skeleton className="size-8 shrink-0 rounded-control" />
          </div>
        ))}
      </Card>
    </div>
  );
};
