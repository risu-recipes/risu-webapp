import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";

const SectionBar: FC = () => (
  <div className="flex flex-col gap-2.5">
    <Skeleton className="h-3 w-28 rounded-control" />
    <Skeleton className="h-3 w-4/5 rounded-control" />
    <Skeleton className="h-10 w-full rounded-control" />
  </div>
);

/** The shape of the user page while it loads: the profile block and a few section bars. */
export const UserLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Skeleton className="size-14 shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-1/2 rounded-control" />
          <Skeleton className="h-3 w-3/4 rounded-control" />
          <Skeleton className="h-3 w-1/3 rounded-control" />
        </div>
      </div>
      <SectionBar />
      <SectionBar />
      <SectionBar />
    </div>
  );
};
