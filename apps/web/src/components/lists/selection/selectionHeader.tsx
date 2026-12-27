import type { FC, RefObject } from "react";
import type { Selection } from "./useSelection";
import { Button } from "@heroui/react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";

interface SelectionHeaderProps {
  selection: Selection<unknown>;
  stopRef: RefObject<HTMLButtonElement | null>;
}

export const SelectionHeader: FC<SelectionHeaderProps> = ({ selection, stopRef }) => {
  const { t } = useTranslation("selection");
  return (
    <div className="selection-header">
      <Button ref={stopRef} isIconOnly variant="ghost" aria-label={t("stop")} onPress={selection.end}>
        <X />
      </Button>
      {/* Not a heading: the page name stays while the count changes */}
      <p role="status" className="selection-header__count">{t("count", { count: selection.selected.length })}</p>
      <Button variant="ghost" className="selection-header__all" onPress={selection.toggleAll}>
        {selection.isAllSelected ? t("none") : t("all")}
      </Button>
    </div>
  );
};
