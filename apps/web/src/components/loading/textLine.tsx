import type { FC } from "react";
import { Skeleton } from "@heroui/react";

interface TextLineProps {
  /** A width class, such as `w-3/5` */
  width: string;
  /** The line height of the real text */
  height?: "h-6" | "h-5";
  /** The bar itself, a little lower than the letters */
  bar?: "h-4" | "h-3";
}

/** One line of text in a skeleton: a box as high as the real line, with a bar in it. */
export const TextLine: FC<TextLineProps> = ({ width, height = "h-5", bar = "h-3" }) => (
  <div className={`flex items-center ${height}`}>
    <Skeleton className={`${bar} rounded-control ${width}`} />
  </div>
);
