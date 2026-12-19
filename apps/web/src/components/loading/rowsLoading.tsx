import type { FC, ReactNode } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

const TITLE_WIDTHS = ["w-2/5", "w-1/2", "w-1/3", "w-3/5"];
const TEXT_WIDTHS = ["w-3/5", "w-2/5", "w-1/2", "w-1/3"];

/** What stands at the start of a row. */
export type RowLead = "none" | "icon" | "small-icon" | "avatar" | "arrows";
/** What stands at the end of a row. */
export type RowTrailing = "none" | "chevron" | "chip" | "button" | "chip-and-button" | "icon-button" | "icon-buttons";

const LEADS: Record<RowLead, ReactNode> = {
  "none": null,
  "icon": <Skeleton className="size-5 shrink-0 rounded-control" />,
  "small-icon": <Skeleton className="size-4 shrink-0 rounded-control" />,
  "avatar": <Skeleton className="size-10 shrink-0 rounded-3xl" />,
  // Two small buttons above each other, to move a row up or down
  "arrows": (
    <div className="flex flex-col">
      <div className="flex size-9 items-center justify-center"><Skeleton className="size-4 rounded-control" /></div>
      <div className="flex size-9 items-center justify-center"><Skeleton className="size-4 rounded-control" /></div>
    </div>
  ),
};

const TRAILING: Record<RowTrailing, ReactNode> = {
  "none": null,
  "chevron": <Skeleton className="size-4 shrink-0 rounded-control" />,
  "chip": <Skeleton className="h-6 w-14 shrink-0 rounded-full" />,
  "button": <Skeleton className="h-9 w-16 shrink-0 rounded-control" />,
  "chip-and-button": (
    <>
      <Skeleton className="h-6 w-14 shrink-0 rounded-full" />
      <Skeleton className="h-9 w-16 shrink-0 rounded-control" />
    </>
  ),
  "icon-button": <Skeleton className="size-9 shrink-0 rounded-control" />,
  "icon-buttons": (
    <>
      <Skeleton className="size-9 shrink-0 rounded-control" />
      <Skeleton className="size-9 shrink-0 rounded-control" />
    </>
  ),
};

/** Row padding: `normal` is the usual row, `dense` fits an avatar and two lines, `tight` a row of buttons. */
const PADDING = { normal: "px-4 py-3", dense: "px-4 py-2", tight: "py-1 pr-2 pl-1" } as const;

/** One line of text: a box as high as the real line, with a bar that is a little lower than the letters. */
const Line: FC<{ height: "h-6" | "h-5" | "h-4"; bar: "h-4" | "h-3" | "h-2.5"; width: string }> = ({ height, bar, width }) => (
  <div className={`flex items-center ${height}`}>
    <Skeleton className={`${bar} rounded-control ${width}`} />
  </div>
);

interface RowsLoadingProps {
  /** How many placeholder rows */
  count?: number;
  /** `separated`: rows with a line between them, as in a plain list; `menu`: rows set in the card with a gap, as in a list of links */
  variant?: "separated" | "menu";
  /** What stands before the text */
  lead?: RowLead;
  /** Whether the row has a title line; a row that is only a small line (a share link) has none */
  hasTitle?: boolean;
  /** How many small lines follow the title line */
  lines?: number;
  /** Whether those lines are the extra small text of a settings row (a description) and not a normal hint */
  isSmallText?: boolean;
  /** What stands after the text */
  trailing?: RowTrailing;
  /** The row's padding, for lists whose rows are tighter than usual */
  padding?: keyof typeof PADDING;
  /** A button below the card, as under the list of meal slots */
  hasButton?: boolean;
}

/**
 * Placeholder rows in a list card while the list loads. The props describe the real row (what stands before and after
 * the text, how many lines it has) so that the card has the height of the real one; match the most common row.
 */
export const RowsLoading: FC<RowsLoadingProps> = ({ count = 4, variant = "separated", lead = "none", hasTitle = true, lines = 1, isSmallText = false, trailing = "none", padding = "normal", hasButton = false }) => {
  const { t } = useTranslation();
  const isMenu = variant === "menu";
  const rows = placeholderIds(count).map((id, index) => (
    <div key={id} className={`flex min-h-12 items-center gap-3 ${PADDING[padding]} ${isMenu ? "" : "list-row"}`}>
      {LEADS[lead]}
      <div className={`flex min-w-0 flex-1 flex-col ${isMenu && !isSmallText ? "gap-0.5" : ""}`}>
        {hasTitle && <Line height="h-6" bar="h-4" width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]!} />}
        {Array.from({ length: lines }, (_, line) => (
          <Line key={line} height={isSmallText ? "h-4" : "h-5"} bar={isSmallText ? "h-2.5" : "h-3"} width={TEXT_WIDTHS[(index + line) % TEXT_WIDTHS.length]!} />
        ))}
      </div>
      {TRAILING[trailing]}
    </div>
  ));
  const card = <Card className="list-card">{isMenu ? <div className="flex flex-col gap-1 p-1">{rows}</div> : rows}</Card>;
  return (
    <div role="status" aria-label={t("loading")} className={hasButton ? "flex flex-col gap-3" : undefined}>
      {card}
      {hasButton && <Skeleton className="h-10 w-full rounded-control" />}
    </div>
  );
};
