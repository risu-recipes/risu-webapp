import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

interface HeaderGridLoadingProps {
  /** `profile`: centred avatar and name above a grid of cards; `collection`: picture and name above rows of recipes */
  variant: "profile" | "collection";
}

/** Placeholder for a page with a header above its recipes (a profile, a collection). */
export const HeaderGridLoading: FC<HeaderGridLoadingProps> = ({ variant }) => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="flex flex-col gap-3">
      {variant === "profile" ? <ProfileHeader /> : <CollectionHeader />}
    </div>
  );
};

const ProfileHeader: FC = () => (
  <>
    <div className="flex flex-col items-center gap-2">
      <Skeleton className="size-20 rounded-full" />
      <Skeleton className="h-8 w-48 rounded-control" />
      <Skeleton className="h-4 w-28 rounded-control" />
      <Skeleton className="h-4 w-56 rounded-control" />
    </div>
    <div className="flex flex-col gap-3">
      <Skeleton className="h-3 w-20 rounded-control" />
      <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 sm:grid-cols-3">
        {placeholderIds(6).map((id) => (
          <div key={id} className="flex flex-col gap-2">
            <Skeleton className="aspect-4/3 w-full rounded-card" />
            <Skeleton className="h-4 w-3/4 rounded-control" />
            <Skeleton className="h-3 w-1/2 rounded-control" />
          </div>
        ))}
      </div>
    </div>
  </>
);

const CollectionHeader: FC = () => (
  <>
    <Skeleton className="aspect-5/2 w-full rounded-card" />
    <Skeleton className="h-8 w-2/3 rounded-control" />
    <div className="flex items-center gap-2">
      <Skeleton className="size-6 rounded-full" />
      <Skeleton className="h-4 w-32 rounded-control" />
    </div>
    <div className="border-border rounded-card divide-border divide-y border">
      {placeholderIds(4).map((id) => (
        <div key={id} className="flex items-center gap-3 p-3">
          <Skeleton className="size-12 shrink-0 rounded-control" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-3/5 rounded-control" />
            <Skeleton className="h-3 w-1/3 rounded-control" />
          </div>
        </div>
      ))}
    </div>
  </>
);
