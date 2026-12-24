import type { UnitSystem } from "@risu/shared/units";
import type { FC } from "react";
import type { CheckedRow } from "../utils/shoppingSections";
import { Button, Card } from "@heroui/react";
import { ChevronDown, ChevronRight } from "lucide-react";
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

/** What is in the cart: folded away at the bottom of the list until opened, struck through, and cleared from there. */
export const CheckedSection: FC<CheckedSectionProps> = ({ rows, system, onToggle, onClear }) => {
  const { t } = useTranslation("shopping");
  const [isOpen, setIsOpen] = useState(false);
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" className="section-label -ms-1 justify-start px-2" aria-expanded={isOpen} onPress={() => setIsOpen(!isOpen)}>
          {t("checked")}
          <Chevron />
        </Button>
        <Button variant="ghost" aria-label={t("clearCheckedLabel")} onPress={onClear}>
          {t("clearChecked")}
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
              itemIds={row.itemIds}
              onToggle={onToggle}
            />
          ))}
        </Card>
      )}
    </section>
  );
};
