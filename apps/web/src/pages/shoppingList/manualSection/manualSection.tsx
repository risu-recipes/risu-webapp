import type { MergedLine } from "@risu/shared/shopping";
import type { FC } from "react";
import type { ManualItemInput } from "../../../api/shoppingList";
import { Card } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ManualLineRow } from "./manualLineRow";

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
        {lines.map((line) => (
          <ManualLineRow
            key={line.key}
            line={line}
            isEditing={line.key === editingKey}
            onEditingChange={(isEditing) => setEditingKey(isEditing ? line.key : null)}
            onToggle={onToggle}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </Card>
    </section>
  );
};
