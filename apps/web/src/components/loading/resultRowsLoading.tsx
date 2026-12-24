import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

const TITLE_WIDTHS = ["w-3/5", "w-2/5", "w-1/2"];

/** Placeholder rows of "What can I cook?": a larger photo, a title and two small lines, without a card. */
export const ResultRowsLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")}>
      {placeholderIds(6).map((id, index) => (
        <div key={id} className="list-row py-2">
          <Skeleton className="size-16 shrink-0 rounded-control" />
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-6 items-center"><Skeleton className={`h-4 rounded-control ${TITLE_WIDTHS[index % TITLE_WIDTHS.length]}`} /></div>
            <div className="flex h-5 items-center"><Skeleton className="h-3 w-1/3 rounded-control" /></div>
            <div className="flex h-5 items-center"><Skeleton className="h-3 w-2/5 rounded-control" /></div>
          </div>
        </div>
      ))}
    </div>
  );
};
