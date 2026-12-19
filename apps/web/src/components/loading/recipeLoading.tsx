import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";

const LINE_WIDTHS = ["w-4/5", "w-3/5", "w-11/12", "w-2/3", "w-3/4"];

const Lines: FC = () => (
  <div className="flex flex-col gap-3">
    {LINE_WIDTHS.map((width) => (
      <Skeleton key={width} className={`h-5 rounded-control ${width}`} />
    ))}
  </div>
);

/** Placeholder for the recipe page: photo, title, stats, tabs and lines of text. */
export const RecipeLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="flex flex-1 flex-col">
      <div className="lg:mt-4">
        <Skeleton className="h-64 w-full rounded-none lg:h-80 lg:rounded-card" />
      </div>
      <div className="bg-background relative -mt-6 flex flex-1 flex-col gap-5 rounded-t-card px-5 pt-4 pb-6 lg:mt-0 lg:pt-6">
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-9 w-4/5 rounded-control" />
          </div>
          <div className="grid auto-cols-fr grid-flow-col gap-2">
            {["prep", "cook", "level", "rating"].map((stat) => (
              <Skeleton key={stat} className="h-14 rounded-card" />
            ))}
          </div>
          <Skeleton className="h-16 rounded-card" />
        </div>
        <div className="flex flex-col gap-3.5 lg:hidden">
          <Skeleton className="h-11 w-full rounded-control" />
          <Lines />
        </div>
        <div className="hidden grid-cols-5 items-start gap-10 lg:grid">
          <div className="col-span-2 flex flex-col gap-3">
            <Skeleton className="h-6 w-32 rounded-control" />
            <Lines />
          </div>
          <div className="col-span-3 flex flex-col gap-3.5">
            <Skeleton className="h-6 w-40 rounded-control" />
            <Lines />
          </div>
        </div>
      </div>
    </div>
  );
};
