import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

const TITLE_WIDTHS = ["w-2/5", "w-1/2", "w-1/3", "w-3/5"];
const TEXT_WIDTHS = ["w-1/4", "w-1/3", "w-1/4", "w-2/5"];

interface EditListLoadingProps {
  /** How many placeholder rows */
  count?: number;
  /** Whether the list has a button for a new entry below its rows */
  hasNewButton?: boolean;
}

/** Placeholder in the shape of an `EditList` (categories, labels, connected AIs): rows with an icon tile, two lines and a pencil, and the new button. */
export const EditListLoading: FC<EditListLoadingProps> = ({ count = 4, hasNewButton = true }) => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")}>
      <Card className="list-card">
        <div className="flex flex-col gap-1 p-1">
          {placeholderIds(count).map((id, index) => (
            <div key={id} className="flex min-h-12 items-center gap-3 px-4 py-3">
              <Skeleton className="size-10 shrink-0 rounded-control" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className={`h-4 rounded-control ${TITLE_WIDTHS[index % TITLE_WIDTHS.length]}`} />
                <Skeleton className={`h-3 rounded-control ${TEXT_WIDTHS[index % TEXT_WIDTHS.length]}`} />
              </div>
              <Skeleton className="size-5 shrink-0 rounded-control" />
            </div>
          ))}
        </div>
        {hasNewButton && (
          <div className="p-2">
            <Skeleton className="h-10 w-full rounded-control" />
          </div>
        )}
      </Card>
    </div>
  );
};
