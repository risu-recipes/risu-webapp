import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { Place } from "../useEntryActions";
import type { EntryIndex } from "../utils/planEntries";
import type { DateRange } from "../utils/planRange";
import { Button, Input, Label, TextField, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { isCalendarDate } from "@risu/shared/calendarDate";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { entryAt, moveOutcome, slotLabel } from "../utils/planEntries";

interface MoveSheetProps {
  entry: MealPlanEntry;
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
export const MoveSheet: FC<MoveSheetProps> = ({ entry, slots, entries, range, isPending, onMove, onClose }) => {
  const { t } = useTranslation(["mealPlan", "common"]);
  const [date, setDate] = useState(entry.date);
  const [slotId, setSlotId] = useState(entry.slotId);
  const isValid = isCalendarDate(date);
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
          <Input type="date" />
        </TextField>
        <div className="flex flex-col gap-2">
          <p className="section-label">{t("moveSheet.slot")}</p>
          <ToggleButtonGroup isDetached aria-label={t("moveSheet.slot")} selectionMode="single" disallowEmptySelection className="flex-wrap justify-start" selectedKeys={[slotId]} onSelectionChange={(keys) => setSlotId(String([...keys][0] ?? slotId))}>
            {slots.map((slot) => (
              <ToggleButton key={slot.id} id={slot.id}>
                {slotLabel(slot)}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </div>
        {outcome === "swap" && occupant && <p className="hint">{t("moveSheet.swapHint", { title: occupant.title })}</p>}
        {outcome === "unknown" && <p className="hint">{t("moveSheet.maybeSwapHint")}</p>}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button variant="ghost" onPress={onClose}>
          {t("common:actions.cancel")}
        </Button>
        <Button variant="primary" isDisabled={!isValid || outcome === "same"} isPending={isPending} onPress={() => void handleMove()}>
          {t(outcome === "swap" ? "moveSheet.swap" : "moveSheet.move")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
