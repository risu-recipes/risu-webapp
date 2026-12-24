import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

/** Placeholder pictures with a title in three columns (the recipes to pick from in "What can I cook?"). */
export const PhotoTilesLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="grid grid-cols-3 gap-x-3 gap-y-4">
      {placeholderIds(12).map((id) => (
        <div key={id} className="flex flex-col gap-1.5">
          <Skeleton className="aspect-4/3 w-full rounded-control" />
          <Skeleton className="h-4 w-4/5 rounded-control" />
        </div>
      ))}
    </div>
  );
};
