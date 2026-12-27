import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";
import { TextLine } from "./textLine";

const TITLE_WIDTHS = ["w-3/5", "w-2/5", "w-1/2", "w-2/3"];

interface PhotoRowsLoadingProps {
  count?: number;
  bordered?: boolean;
  lead?: "photo" | "checkbox";
  hasStepper?: boolean;
  hasNewButton?: boolean;
}

export const PhotoRowsLoading: FC<PhotoRowsLoadingProps> = ({ count = 5, bordered = false, lead = "photo", hasStepper = false, hasNewButton = false }) => {
  const { t } = useTranslation();
  const isTick = lead === "checkbox";
  // Picker rows are buttons, with text a size smaller
  const titleHeight = bordered ? "h-6" : "h-5";
  return (
    <div role="status" aria-label={t("loading")} className={`flex flex-col ${bordered ? "border-border rounded-card border" : ""}`}>
      {placeholderIds(count).map((id, index) => (
        <div key={id} className={`list-row gap-3 ${isTick ? "min-h-[3.5625rem] px-4" : bordered ? "px-3 py-2" : "px-1 py-2"}`}>
          {isTick ? <Skeleton className="size-5 shrink-0 rounded-control" /> : <Skeleton className="size-10 shrink-0 rounded-control" />}
          <div className="flex min-w-0 flex-1 flex-col">
            <TextLine height={titleHeight} bar="h-4" width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]!} />
            <TextLine width="w-1/4" />
          </div>
          {hasStepper && <Skeleton className="h-9 w-36 shrink-0 rounded-control" />}
        </div>
      ))}
      {hasNewButton && (
        <div className="p-3">
          <Skeleton className="h-4 w-1/3 rounded-control" />
        </div>
      )}
    </div>
  );
};
