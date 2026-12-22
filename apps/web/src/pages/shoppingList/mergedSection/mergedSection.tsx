import type { AisleLines, MergedLine } from "@risu/shared/shopping";
import type { UnitSystem } from "@risu/shared/units";
import type { FC } from "react";
import type { ManualItemInput } from "../../../api/shoppingList";
import { Card } from "@heroui/react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { aisleIcons } from "../../../utils/foods/aisleIcons";
import { ManualLineRow } from "../manualSection/manualLineRow";
import { ShoppingRow } from "../shoppingRow/shoppingRow";
import { lineAmountText } from "../utils/amountText";
import { lineRecipeTitles } from "../utils/shoppingSections";

interface MergedSectionProps {
  aisles: AisleLines[];
  system: UnitSystem;
  onToggle: (itemIds: string[], checked: boolean) => void;
  /** Changes a manual item; answers whether the change was saved */
  onEdit: (line: MergedLine, item: ManualItemInput) => Promise<boolean>;
  onDelete: (line: MergedLine) => void;
}

/**
 * The merged view: one line per food (or per name, for what is no food) with the recipes it comes from, grouped by the
 * aisle of the shop. The items typed in by hand are among them, where their food is, and can be changed in place.
 */
export const MergedSection: FC<MergedSectionProps> = ({ aisles, ...props }) => {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      {aisles.map((group) => (
        <AisleSection key={group.aisle} group={group} editingKey={editingKey} onEditingChange={setEditingKey} {...props} />
      ))}
    </div>
  );
};

interface AisleSectionProps extends Omit<MergedSectionProps, "aisles"> {
  group: AisleLines;
  editingKey: string | null;
  onEditingChange: (key: string | null) => void;
}

const AisleSection: FC<AisleSectionProps> = ({ group: { aisle, lines }, system, onToggle, onEdit, onDelete, editingKey, onEditingChange }) => {
  const { t } = useTranslation(["shopping", "common"]);
  const headingId = useId();
  const Icon = aisleIcons[aisle];
  return (
    <section className="flex flex-col gap-2" aria-labelledby={headingId} data-aisle={aisle}>
      <div className="flex items-center gap-2 px-1 text-muted">
        <Icon aria-hidden className="size-3.5 shrink-0" />
        <h2 id={headingId} className="section-label flex-1">
          {t(`common:aisles.${aisle}`)}
        </h2>
        <span className="hint">{lines.length}</span>
      </div>
      <Card className="list-card">
        {lines.map((line) => {
          if (line.manual) {
            return (
              <ManualLineRow
                key={line.key}
                line={line}
                isEditing={line.key === editingKey}
                onEditingChange={(isEditing) => onEditingChange(isEditing ? line.key : null)}
                onToggle={onToggle}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            );
          }
          const titles = lineRecipeTitles(line);
          return (
            <ShoppingRow
              key={line.key}
              name={line.name}
              amount={lineAmountText(line, system)}
              note={titles.length > 0 ? t("merged.from", { titles: titles.join(", ") }) : undefined}
              isChecked={false}
              onToggle={(checked) => onToggle(line.itemIds, checked)}
            />
          );
        })}
      </Card>
    </section>
  );
};
