import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

const WIDTHS = ["w-28", "w-24", "w-24", "w-26", "w-28", "w-24", "w-32", "w-28"];

/** Placeholder groups of food chips ("What can I cook?"): a small heading and wrapping chips. */
export const FoodChipsLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="flex flex-col gap-4">
      {placeholderIds(3).map((group) => (
        <div key={group} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-24 rounded-control" />
          <div className="flex flex-wrap gap-2">
            {placeholderIds(8).map((id, index) => <Skeleton key={id} className={`h-9 rounded-control ${WIDTHS[index]}`} />)}
          </div>
        </div>
      ))}
    </div>
  );
};
