import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { CardGrid } from "./cardGrid";

interface CardGridLoadingProps {
  /** How many placeholder cards; enough to fill the first screen */
  count?: number;
}

/** Placeholder cards in the shape of the recipe and collection cards while a card grid loads. */
export const CardGridLoading: FC<CardGridLoadingProps> = ({ count = 6 }) => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")}>
      <CardGrid>
        {Array.from({ length: count }).map((_, index) => (
          // Placeholders are all alike
          // eslint-disable-next-line react/no-array-index-key
          <div key={index} className="flex flex-col gap-2">
            <Skeleton className="aspect-4/3 w-full rounded-card" />
            <Skeleton className="h-4 w-3/4 rounded-control" />
            <Skeleton className="h-3 w-1/2 rounded-control" />
          </div>
        ))}
      </CardGrid>
    </div>
  );
};
