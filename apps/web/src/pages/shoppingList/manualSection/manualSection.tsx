import type { MergedLine } from "@risu/shared/shopping";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ShoppingRow } from "../shoppingRow/shoppingRow";
import { amountText } from "../utils/amountText";

interface ManualSectionProps {
  lines: MergedLine[];
  onToggle: (itemIds: string[], checked: boolean) => void;
  onDelete: (line: MergedLine) => void;
}

/** The items typed in by hand, in a group of their own. */
export const ManualSection: FC<ManualSectionProps> = ({ lines, onToggle, onDelete }) => {
  const { t } = useTranslation("shopping");
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 px-1">
        <p className="section-label flex-1">{t("manual.title")}</p>
        <span className="hint">{lines.length}</span>
      </div>
      <Card className="list-card">
        {lines.map((line) => (
          <ShoppingRow
            key={line.key}
            name={line.name}
            amount={amountText(line, "original")}
            isChecked={false}
            onToggle={(checked) => onToggle(line.itemIds, checked)}
            onDelete={() => onDelete(line)}
            deleteLabel={t("manual.delete", { name: line.name })}
          />
        ))}
      </Card>
    </section>
  );
};
