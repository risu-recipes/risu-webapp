import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { MoveDirection } from "../../../utils/admin/labelOrder";
import { Button, Card } from "@heroui/react";
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { slotLabel } from "../utils/planEntries";
import { canAddSlot, canRemoveSlot } from "../utils/slotList";

interface SlotListProps {
  slots: MealPlanSlot[];
  onRename: (slot: MealPlanSlot) => void;
  onRemove: (slot: MealPlanSlot) => void;
  onMove: (slot: MealPlanSlot, direction: MoveDirection) => void;
  onAdd: () => void;
}

/** Card with a row per meal slot, in plan order, with buttons to move, rename and remove it, and the one for a new slot. */
export const SlotList: FC<SlotListProps> = ({ slots, onRename, onRemove, onMove, onAdd }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <div className="flex flex-col gap-3">
      <Card className="list-card" role="list" aria-label={t("settings.slots.list")}>
        {slots.map((slot, index) => {
          const name = slotLabel(slot);
          return (
            <div key={slot.id} role="listitem" className="list-row py-1 pr-2 pl-1">
              <div className="flex flex-col">
                <Button isIconOnly size="sm" variant="ghost" aria-label={t("settings.slots.moveUp", { name })} isDisabled={index === 0} onPress={() => onMove(slot, "up")}>
                  <ChevronUp />
                </Button>
                <Button isIconOnly size="sm" variant="ghost" aria-label={t("settings.slots.moveDown", { name })} isDisabled={index === slots.length - 1} onPress={() => onMove(slot, "down")}>
                  <ChevronDown />
                </Button>
              </div>
              <span className="row-title min-w-0 flex-1 truncate">{name}</span>
              <Button isIconOnly variant="ghost" aria-label={t("settings.slots.rename", { name })} onPress={() => onRename(slot)}>
                <Pencil />
              </Button>
              <Button isIconOnly variant="ghost" className="text-danger" aria-label={t("settings.slots.remove", { name })} isDisabled={!canRemoveSlot(slots)} onPress={() => onRemove(slot)}>
                <Trash2 />
              </Button>
            </div>
          );
        })}
      </Card>
      <Button fullWidth variant="secondary" isDisabled={!canAddSlot(slots)} onPress={onAdd}>
        <Plus />
        {t("settings.slots.add")}
      </Button>
    </div>
  );
};
