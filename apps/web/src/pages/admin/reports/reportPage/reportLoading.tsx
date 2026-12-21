import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";

const EntryRow: FC = () => (
  <div className="list-row flex-col items-start gap-0.5 px-4 py-3">
    <div className="flex h-6 items-center"><Skeleton className="h-4 w-2/5 rounded-control" /></div>
    <div className="flex h-5 items-center"><Skeleton className="h-3 w-3/5 rounded-control" /></div>
  </div>
);

/** The shape of the report page while it loads: target card with link row, the reports, three buttons. */
export const ReportLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="flex flex-col gap-6">
      <Card className="list-card">
        <div className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="size-10 shrink-0 rounded-control" />
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-6 items-center"><Skeleton className="h-4 w-1/2 rounded-control" /></div>
            <div className="flex h-5 items-center"><Skeleton className="h-3 w-2/3 rounded-control" /></div>
          </div>
        </div>
        <div className="flex min-h-12 items-center gap-3 border-t border-separator px-4 py-3">
          <Skeleton className="size-5 shrink-0 rounded-control" />
          <Skeleton className="h-4 w-1/3 rounded-control" />
          <Skeleton className="ms-auto size-4 shrink-0 rounded-control" />
        </div>
      </Card>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3 w-24 rounded-control" />
        <Card className="list-card">
          <EntryRow />
          <EntryRow />
        </Card>
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-full rounded-control" />
        <Skeleton className="h-10 w-full rounded-control" />
        <Skeleton className="h-10 w-full rounded-control" />
      </div>
    </div>
  );
};
