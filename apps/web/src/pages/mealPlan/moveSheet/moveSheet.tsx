import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { Place } from "../useEntryActions";
import type { EntryIndex } from "../utils/planEntries";
import type { DateRange } from "../utils/planRange";
import { Button, Input, Label, TextField } from "@heroui/react";
import { isCalendarDate } from "@risu/shared/calendarDate";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { entryAt, moveOutcome, slotLabel } from "../utils/planEntries";

interface MoveSheetProps {
  entry: MealPlanEntry;
  /** The first day to move to: past days do not change any more */
  today: string;
  slots: MealPlanSlot[];
  /** The entries in view, to tell what the target holds (the plan swaps with it) */
  entries: EntryIndex;
  /** The days `entries` covers */
  range: DateRange;
  isPending: boolean;
  /** Answers whether it worked; the sheet closes then */
  onMove: (place: Place) => Promise<boolean>;
  onClose: () => void;
}

/** Sheet to move an entry to another day and slot; an occupied target swaps places with it. */
export const MoveSheet: FC<MoveSheetProps> = ({ entry, today, slots, entries, range, isPending, onMove, onClose }) => {
  const { t } = useTranslation(["mealPlan", "common"]);
  const [date, setDate] = useState(entry.date);
  const [slotId, setSlotId] = useState(entry.slotId);
  const isPast = isCalendarDate(date) && date < today;
  const isValid = isCalendarDate(date) && !isPast;
  const outcome = isValid ? moveOutcome(entries, range, entry, date, slotId) : "same";
  const occupant = isValid ? entryAt(entries, date, slotId) : undefined;

  const handleMove = async () => {
    if (await onMove({ date, slotId })) onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("moveSheet.title", { title: entry.title })}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <TextField fullWidth value={date} onChange={setDate} isInvalid={!isValid}>
          <Label>{t("moveSheet.day")}</Label>
          <Input type="date" min={today} />
        </TextField>
        {isPast && <p className="text-danger text-sm">{t("moveSheet.past")}</p>}
        <ChipGroup
          selectionMode="single"
          label={t("moveSheet.slot")}
          options={slots.map((slot) => ({ id: slot.id, label: slotLabel(slot) }))}
          value={slotId}
          onChange={setSlotId}
        />
        {outcome === "swap" && occupant && <p className="hint">{t("moveSheet.swapHint", { title: occupant.title })}</p>}
        {outcome === "unknown" && <p className="hint">{t("moveSheet.maybeSwapHint")}</p>}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={onClose} />
        <Button variant="primary" isDisabled={!isValid || outcome === "same"} isPending={isPending} onPress={() => void handleMove()}>
          {t(outcome === "swap" ? "moveSheet.swap" : "moveSheet.move")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
