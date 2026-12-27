import type { FC, ReactNode } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";
import { TextLine } from "./textLine";

const TITLE_WIDTHS = ["w-2/5", "w-1/2", "w-1/3", "w-3/5"];
const TEXT_WIDTHS = ["w-3/5", "w-2/5", "w-1/2", "w-1/3"];

export type RowLead = "none" | "icon" | "small-icon" | "avatar" | "handle";
export type RowTrailing = "none" | "chevron" | "chip" | "button" | "chip-and-button" | "icon-button" | "icon-buttons";

const LEADS: Record<RowLead, ReactNode> = {
  "none": null,
  "icon": <Skeleton className="size-5 shrink-0 rounded-control" />,
  "small-icon": <Skeleton className="size-4 shrink-0 rounded-control" />,
  "avatar": <Skeleton className="size-10 shrink-0 rounded-3xl" />,
  "handle": <div className="flex size-11 shrink-0 items-center justify-center"><Skeleton className="h-5 w-4 rounded-control" /></div>,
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

/** dense fits an avatar and two lines; tight is for rows with a drag handle */
const PADDING = { normal: "px-4 py-3", dense: "px-4 py-2", tight: "px-1" } as const;

interface RowsLoadingProps {
  count?: number;
  /** separated has lines between rows; menu has a gap, like a list of links */
  variant?: "separated" | "menu";
  lead?: RowLead;
  hasTitle?: boolean;
  lines?: number;
  trailing?: RowTrailing;
  padding?: keyof typeof PADDING;
}

/** Props describe the most common real row so the card keeps the real height */
export const RowsLoading: FC<RowsLoadingProps> = ({ count = 4, variant = "separated", lead = "none", hasTitle = true, lines = 1, trailing = "none", padding = "normal" }) => {
  const { t } = useTranslation();
  const isMenu = variant === "menu";
  const rows = placeholderIds(count).map((id, index) => (
    <div key={id} className={`flex min-h-12 items-center gap-3 ${PADDING[padding]} ${isMenu ? "" : "list-row"}`}>
      {LEADS[lead]}
      <div className={`flex min-w-0 flex-1 flex-col ${isMenu ? "gap-0.5" : ""}`}>
        {hasTitle && <TextLine height="h-6" bar="h-4" width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]!} />}
        {Array.from({ length: lines }, (_, line) => (
          <TextLine key={line} width={TEXT_WIDTHS[(index + line) % TEXT_WIDTHS.length]!} />
        ))}
      </div>
      {TRAILING[trailing]}
    </div>
  ));
  const card = <Card className="list-card">{isMenu ? <div className="flex flex-col gap-1 p-1">{rows}</div> : rows}</Card>;
  return (
    <div role="status" aria-label={t("loading")}>
      {card}
    </div>
  );
};
