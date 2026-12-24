import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { fullDayLabel } from "@/utils/dates/dayLabels";
import { EntryTile } from "../entryTile/entryTile";
import { slotLabel } from "../utils/planEntries";

interface SlotRowProps {
  date: string;
  slot: MealPlanSlot;
  entry: MealPlanEntry | undefined;
  onAdd: () => void;
  onOpen: (entry: MealPlanEntry) => void;
}

/** One meal of a day: the slot's name and its entry, or a quiet button to add one. */
export const SlotRow: FC<SlotRowProps> = ({ date, slot, entry, onAdd, onOpen }) => {
  const { t } = useTranslation("mealPlan");
  const name = slotLabel(slot);
  return (
    <div className="list-row gap-3 px-3 py-1">
      <span className="plan-slot-label">{name}</span>
      {entry ? (
        <EntryTile entry={entry} onOpen={() => onOpen(entry)} />
      ) : (
        <Button variant="ghost" className="plan-add -ms-2 min-w-0 flex-1 justify-start px-2" aria-label={t("slot.addFor", { slot: name, date: fullDayLabel(date) })} onPress={onAdd}>
          <Plus />
          {t("slot.add")}
        </Button>
      )}
    </div>
  );
};
