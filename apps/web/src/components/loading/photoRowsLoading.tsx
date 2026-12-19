import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

const TITLE_WIDTHS = ["w-3/5", "w-2/5", "w-1/2", "w-2/3"];

interface PhotoRowsLoadingProps {
  /** How many placeholder rows */
  count?: number;
  /** Frame the rows like the bordered list of a sheet, with the rows set in it */
  bordered?: boolean;
  /** What stands before the text: a small photo (recipes) or a tick box (collections) */
  lead?: "photo" | "checkbox";
  /** A stepper after the text, as on the recipes of the shopping list sheet */
  hasStepper?: boolean;
  /** The "new" button that ends the list of collections */
  hasNewButton?: boolean;
}

/** Placeholder rows in sheets: a small photo or a tick box, a title and a small line. */
export const PhotoRowsLoading: FC<PhotoRowsLoadingProps> = ({ count = 5, bordered = false, lead = "photo", hasStepper = false, hasNewButton = false }) => {
  const { t } = useTranslation();
  const isTick = lead === "checkbox";
  // The recipe picker's rows are buttons, whose text is a size smaller than that of the rows of a bordered list
  const titleHeight = bordered ? "h-6" : "h-5";
  return (
    <div role="status" aria-label={t("loading")} className={`flex flex-col ${bordered ? "border-border rounded-card border" : ""}`}>
      {placeholderIds(count).map((id, index) => (
        <div key={id} className={`list-row gap-3 ${isTick ? "min-h-[3.5625rem] px-4" : bordered ? "px-3 py-2" : "px-1 py-2"}`}>
          {isTick ? <Skeleton className="size-5 shrink-0 rounded-control" /> : <Skeleton className="size-10 shrink-0 rounded-control" />}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className={`flex items-center ${titleHeight}`}><Skeleton className={`h-4 rounded-control ${TITLE_WIDTHS[index % TITLE_WIDTHS.length]}`} /></div>
            <div className="flex h-5 items-center"><Skeleton className="h-3 w-1/4 rounded-control" /></div>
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
