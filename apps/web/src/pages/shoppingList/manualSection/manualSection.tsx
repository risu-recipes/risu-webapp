import type { MergedLine } from "@risu/shared/shopping";
import type { FC } from "react";
import type { ManualItemInput } from "../../../api/shoppingList";
import { Card } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ShoppingRow } from "../shoppingRow/shoppingRow";
import { amountText } from "../utils/amountText";
import { EditItemRow } from "./editItemRow";

interface ManualSectionProps {
  lines: MergedLine[];
  onToggle: (itemIds: string[], checked: boolean) => void;
  /** Answers whether the change was saved */
  onEdit: (line: MergedLine, item: ManualItemInput) => Promise<boolean>;
  onDelete: (line: MergedLine) => void;
}

/** The items typed in by hand, in a group of their own. */
export const ManualSection: FC<ManualSectionProps> = ({ lines, onToggle, onEdit, onDelete }) => {
  const { t } = useTranslation("shopping");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 px-1">
        <p className="section-label flex-1">{t("manual.title")}</p>
        <span className="hint">{lines.length}</span>
      </div>
      <Card className="list-card">
        {lines.map((line) =>
          line.key === editingKey ? (
            <EditItemRow key={line.key} item={{ name: line.name, amount: line.amount, unit: line.unit }} onSave={(item) => onEdit(line, item)} onCancel={() => setEditingKey(null)} />
          ) : (
            <ShoppingRow
              key={line.key}
              name={line.name}
              amount={amountText(line, "original")}
              isChecked={false}
              onToggle={(checked) => onToggle(line.itemIds, checked)}
              onEdit={() => setEditingKey(line.key)}
              editLabel={t("manual.edit", { name: line.name })}
              onDelete={() => onDelete(line)}
              deleteLabel={t("manual.delete", { name: line.name })}
            />
          )
        )}
      </Card>
    </section>
  );
};
