import type { FoodContent } from "@risu/shared/foods/contents";
import type { FC } from "react";
import { TriangleAlert } from "lucide-react";
import { contentsLine } from "@/utils/foods/contentText";

interface UnsuitableMarkProps {
  contents: readonly FoodContent[];
  /** Whom they do not suit, for screen readers */
  label: string;
  /** Cut off with an ellipsis instead of wrapping */
  isOneLine?: boolean;
}

/** The contents of a recipe that do not suit someone; nothing when there are none */
export const UnsuitableMark: FC<UnsuitableMarkProps> = ({ contents, label, isOneLine }) =>
  contents.length > 0 && (
    <span className="text-danger flex min-w-0 items-center gap-1.5 text-sm font-normal">
      <TriangleAlert className="size-4 shrink-0" aria-hidden />
      <span className="sr-only">{label}</span>
      <span className={isOneLine ? "truncate" : ""}>{contentsLine(contents)}</span>
    </span>
  );
