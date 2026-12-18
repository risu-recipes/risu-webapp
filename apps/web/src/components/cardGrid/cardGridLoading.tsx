import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { CardGrid } from "./cardGrid";

export const CardGridLoading: FC = () => (
  <CardGrid>
    {Array.from({ length: 6 }).map((_, index) => (
      <div key={index} className="flex flex-col gap-2">
        <Skeleton className="aspect-4/3 w-full rounded-card" />
        <Skeleton className="h-4 w-3/4 rounded-control" />
        <Skeleton className="h-3 w-1/2 rounded-control" />
      </div>
    ))}
  </CardGrid>
);
