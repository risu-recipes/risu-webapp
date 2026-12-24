import type { MergedLine } from "@risu/shared/shoppingMerge";
import { Button } from "@heroui/react";
import { Ellipsis } from "lucide-react";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { ShoppingRow } from "../shoppingRow/shoppingRow";
import { amountText } from "../utils/amountText";
import { sameContent } from "../utils/sameContent";

interface ManualLineRowProps {
  /** An item typed in by hand */
  line: MergedLine;
  onToggle: (itemIds: string[], checked: boolean) => void;
  /** Opens the sheet to change or remove it */
  onEdit: (line: MergedLine) => void;
}

/** An item typed in by hand, as typed: tapping it ticks it, its ⋯ opens the sheet to change or remove it. */
export const ManualLineRow = memo(({ line, onToggle, onEdit }: ManualLineRowProps) => {
  const { t } = useTranslation("shopping");
  return (
    <ShoppingRow
      name={line.name}
      amount={amountText(line, "original")}
      isChecked={false}
      itemIds={line.itemIds}
      onToggle={onToggle}
      end={(
        <Button isIconOnly variant="ghost" className="shopping-row__more" aria-label={t("manual.options", { name: line.name })} aria-haspopup="dialog" onPress={() => onEdit(line)}>
          <Ellipsis />
        </Button>
      )}
    />
  );
}, (before, after) => sameContent(before, after, "line"));
