import type { MergedLine } from "@risu/shared/shopping";
import type { FC } from "react";
import type { ManualItemInput } from "../../../api/shoppingList";
import { useTranslation } from "react-i18next";
import { ShoppingRow } from "../shoppingRow/shoppingRow";
import { amountText } from "../utils/amountText";
import { EditItemRow } from "./editItemRow";

interface ManualLineRowProps {
  /** An item typed in by hand */
  line: MergedLine;
  isEditing: boolean;
  onEditingChange: (isEditing: boolean) => void;
  onToggle: (itemIds: string[], checked: boolean) => void;
  /** Answers whether the change was saved */
  onEdit: (line: MergedLine, item: ManualItemInput) => Promise<boolean>;
  onDelete: (line: MergedLine) => void;
}

/** An item typed in by hand, as typed, with buttons to change it in place and to delete it */
export const ManualLineRow: FC<ManualLineRowProps> = ({ line, isEditing, onEditingChange, onToggle, onEdit, onDelete }) => {
  const { t } = useTranslation("shopping");
  if (isEditing) {
    return <EditItemRow item={{ name: line.name, amount: line.amount, unit: line.unit }} onSave={(item) => onEdit(line, item)} onCancel={() => onEditingChange(false)} />;
  }
  return (
    <ShoppingRow
      name={line.name}
      amount={amountText(line, "original")}
      isChecked={false}
      onToggle={(checked) => onToggle(line.itemIds, checked)}
      onEdit={() => onEditingChange(true)}
      editLabel={t("manual.edit", { name: line.name })}
      onDelete={() => onDelete(line)}
      deleteLabel={t("manual.delete", { name: line.name })}
    />
  );
};
