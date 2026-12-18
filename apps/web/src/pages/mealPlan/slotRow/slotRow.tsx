import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { EntryTile } from "../entryTile/entryTile";
import { fullDayLabel } from "../utils/planDates";
import { slotLabel } from "../utils/planEntries";

interface SlotRowProps {
  date: string;
  slot: MealPlanSlot;
  entry: MealPlanEntry | undefined;
  isShared: boolean;
  onAdd: () => void;
  onOpen: (entry: MealPlanEntry) => void;
}

/** One meal of a day: the slot's name and its entry, or a dashed button to add one. */
export const SlotRow: FC<SlotRowProps> = ({ date, slot, entry, isShared, onAdd, onOpen }) => {
  const { t } = useTranslation("mealPlan");
  const name = slotLabel(slot);
  return (
    <div className="list-row gap-3 px-3 py-2">
      <span className="plan-slot-label">{name}</span>
      {entry ? (
        <EntryTile entry={entry} isShared={isShared} onOpen={() => onOpen(entry)} />
      ) : (
        <Button fullWidth variant="outline" className="plan-add" aria-label={t("slot.addFor", { slot: name, date: fullDayLabel(date) })} onPress={onAdd}>
          <Plus />
          {t("slot.add")}
        </Button>
      )}
    </div>
  );
};
