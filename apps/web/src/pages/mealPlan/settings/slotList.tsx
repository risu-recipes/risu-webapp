import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SortableList } from "../../../components/sortableList/sortableList";
import { slotLabel } from "../utils/planEntries";
import { canAddSlot, canRemoveSlot } from "../utils/slotList";

interface SlotListProps {
  slots: MealPlanSlot[];
  onRename: (slot: MealPlanSlot) => void;
  onRemove: (slot: MealPlanSlot) => void;
  /** A slot was dropped at another index */
  onReorder: (slot: MealPlanSlot, toIndex: number) => void | Promise<unknown>;
  onAdd: () => void;
}

/** Card with a row per meal slot, in plan order, with a handle to drag it and buttons to rename and remove it, and the one for a new slot. */
export const SlotList: FC<SlotListProps> = ({ slots, onRename, onRemove, onReorder, onAdd }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <div className="flex flex-col gap-3">
      <Card className="list-card">
        <SortableList
          items={slots}
          getId={(slot) => slot.id}
          getName={slotLabel}
          onReorder={(from, to) => onReorder(slots[from]!, to)}
          role="list"
          aria-label={t("settings.slots.list")}
          itemRole="listitem"
          itemClassName="list-row py-1 pr-2 pl-1"
          renderItem={(slot, _index, handle) => {
            const name = slotLabel(slot);
            return (
              <>
                {handle}
                <span className="row-title min-w-0 flex-1 truncate">{name}</span>
                <Button isIconOnly variant="ghost" aria-label={t("settings.slots.rename", { name })} onPress={() => onRename(slot)}>
                  <Pencil />
                </Button>
                <Button isIconOnly variant="ghost" className="text-danger" aria-label={t("settings.slots.remove", { name })} isDisabled={!canRemoveSlot(slots)} onPress={() => onRemove(slot)}>
                  <Trash2 />
                </Button>
              </>
            );
          }}
        />
      </Card>
      <Button fullWidth variant="secondary" isDisabled={!canAddSlot(slots)} onPress={onAdd}>
        <Plus />
        {t("settings.slots.add")}
      </Button>
    </div>
  );
};
