import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

const GROUPS = [{ id: "first", rows: 4 }, { id: "second", rows: 3 }];
const NAME_WIDTHS = ["w-2/5", "w-1/2", "w-1/3", "w-3/5"];

/** Placeholder for the shopping list: the add field and cards of a recipe's items. */
export const ShoppingLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="flex flex-col gap-3">
      <Skeleton className="h-10 w-full rounded-control" />
      {GROUPS.map(({ id, rows }, group) => (
        <Card key={id} className="list-card">
          <div className="flex min-h-13 items-center justify-between px-4">
            <Skeleton className="h-5 w-1/2 rounded-control" />
            <Skeleton className="h-3 w-16 rounded-control" />
          </div>
          {placeholderIds(rows).map((rowId, row) => (
            <div key={rowId} className="shopping-row min-h-14 gap-3 px-4">
              <Skeleton className="size-5 shrink-0 rounded-control" />
              <Skeleton className={`h-4 rounded-control ${NAME_WIDTHS[(row + group) % NAME_WIDTHS.length]}`} />
              <Skeleton className="ms-auto h-3 w-12 rounded-control" />
            </div>
          ))}
        </Card>
      ))}
    </div>
  );
};
