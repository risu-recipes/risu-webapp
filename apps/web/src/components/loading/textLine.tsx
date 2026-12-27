import type { FC } from "react";
import { Skeleton } from "@heroui/react";

interface TextLineProps {
  width: string;
  height?: "h-6" | "h-5";
  bar?: "h-4" | "h-3";
}

export const TextLine: FC<TextLineProps> = ({ width, height = "h-5", bar = "h-3" }) => (
  <div className={`flex items-center ${height}`}>
    <Skeleton className={`${bar} rounded-control ${width}`} />
  </div>
);
