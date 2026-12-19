import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

const WIDTHS = ["w-12", "w-16", "w-20", "w-24", "w-20", "w-16"];

interface ChipsLoadingProps {
  /** How many placeholder chips */
  count?: number;
}

/** Placeholder chips in the same size as the toggle buttons (the category row on home) while they load. */
export const ChipsLoading: FC<ChipsLoadingProps> = ({ count = 6 }) => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")} className="flex gap-2">
      {placeholderIds(count).map((id, index) => (
        <Skeleton key={id} className={`h-10 shrink-0 rounded-3xl md:h-9 ${WIDTHS[index % WIDTHS.length]}`} />
      ))}
    </div>
  );
};
