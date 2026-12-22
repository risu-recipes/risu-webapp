import type { UnitSystem } from "@risu/shared/units";
import type { FC } from "react";
import type { CheckedRow } from "../utils/shoppingSections";
import { Button, Card } from "@heroui/react";
import { ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ShoppingRow } from "../shoppingRow/shoppingRow";
import { lineAmountText } from "../utils/amountText";

interface CheckedSectionProps {
  rows: CheckedRow[];
  system: UnitSystem;
  onToggle: (itemIds: string[], checked: boolean) => void;
  onClear: () => void;
}

/** What is in the cart: struck through at the bottom of the list, can be folded away and cleared. */
export const CheckedSection: FC<CheckedSectionProps> = ({ rows, system, onToggle, onClear }) => {
  const { t } = useTranslation("shopping");
  const [isOpen, setIsOpen] = useState(true);
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Button variant="ghost" className="section-label flex-1 justify-start px-1" aria-expanded={isOpen} onPress={() => setIsOpen(!isOpen)}>
          {t("checked", { count: rows.length })}
          <Chevron />
        </Button>
        <Button variant="outline" onPress={onClear}>
          <Trash2 />
          {t("clearChecked", { count: rows.length })}
        </Button>
      </div>
      {isOpen && (
        <Card className="list-card">
          {rows.map((row) => (
            <ShoppingRow
              key={row.key}
              name={row.name}
              amount={lineAmountText(row, system)}
              isChecked
              onToggle={(checked) => onToggle(row.itemIds, checked)}
            />
          ))}
        </Card>
      )}
    </section>
  );
};
