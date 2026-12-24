import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { recipeRowPhoto } from "../recipe/recipeRow/recipeRowLink";
import { placeholderIds } from "./placeholderIds";
import { TextLine } from "./textLine";

const TITLE_WIDTHS = ["w-3/5", "w-2/5", "w-1/2"];

interface ResultRowsLoadingProps {
  count?: number;
  /** Small lines under the title */
  lines?: 1 | 2;
  className?: string;
}

/** Placeholder rows of "What can I cook?" and of the recipe lists: a larger photo, a title and small lines, without a card. */
export const ResultRowsLoading: FC<ResultRowsLoadingProps> = ({ count = 6, lines = 2, className }) => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className={className}>
      {placeholderIds(count).map((id, index) => (
        <div key={id} className="list-row py-2">
          <Skeleton className={recipeRowPhoto.className} />
          <div className="flex min-w-0 flex-1 flex-col">
            <TextLine height="h-6" bar="h-4" width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]!} />
            <TextLine width="w-1/3" />
            {lines > 1 && <TextLine width="w-2/5" />}
          </div>
        </div>
      ))}
    </div>
  );
};
