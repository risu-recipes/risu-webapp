import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SortableList } from "../../../components/sortableList/sortableList";
import { slotLabel } from "../utils/planEntries";
import { canAddSlot } from "../utils/slotList";

interface SlotListProps {
  slots: MealPlanSlot[];
  /** A slot was tapped, to rename or remove it */
  onEdit: (slot: MealPlanSlot) => void;
  /** A slot was dropped at another index */
  onReorder: (slot: MealPlanSlot, toIndex: number) => void | Promise<unknown>;
  onAdd: () => void;
}

/** Card with a row per meal slot, in plan order, with a handle to drag it; tapping a slot opens its sheet, and the last row adds one. */
export const SlotList: FC<SlotListProps> = ({ slots, onEdit, onReorder, onAdd }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <Card className="list-card">
      <SortableList
        items={slots}
        getId={(slot) => slot.id}
        getName={slotLabel}
        onReorder={(from, to) => onReorder(slots[from]!, to)}
        role="list"
        aria-label={t("settings.slots.list")}
        itemRole="listitem"
        itemClassName="list-row gap-0 px-1 last:border-b"
        renderItem={(slot, _index, handle) => {
          const name = slotLabel(slot);
          return (
            <>
              {handle}
              <Button variant="ghost" className="min-w-0 flex-1 justify-start px-0" aria-label={t("settings.slots.edit", { name })} onPress={() => onEdit(slot)}>
                <span className="row-title truncate">{name}</span>
              </Button>
            </>
          );
        }}
      />
      <Button fullWidth variant="ghost" className="list-add" isDisabled={!canAddSlot(slots)} onPress={onAdd}>
        <Plus />
        {t("settings.slots.add")}
      </Button>
    </Card>
  );
};
