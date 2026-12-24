import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";

/** The shape of the user page while it loads: the header, the role control and the card of access rows. */
export const UserLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Skeleton className="size-14 shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-1/2 rounded-control" />
          <Skeleton className="h-3 w-3/4 rounded-control" />
          <Skeleton className="h-3 w-1/2 rounded-control" />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3 w-12 rounded-control" />
        <Skeleton className="h-10 w-full rounded-control" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3 w-16 rounded-control" />
        <Card className="list-card">
          {["w-2/5", "w-1/2", "w-1/4"].map((width) => (
            <div key={width} className="list-row px-4 py-3">
              <Skeleton className={`h-4 rounded-control ${width}`} />
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
};
