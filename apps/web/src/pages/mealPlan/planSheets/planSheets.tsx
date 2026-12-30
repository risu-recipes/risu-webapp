import type { MealPlanInfo } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { useEntryActions } from "../useEntryActions";
import type { EntryIndex } from "../utils/planEntries";
import type { DateRange } from "../utils/planRange";
import type { PlanSheet } from "../utils/planSheet";
import { AddEntrySheet } from "../addEntrySheet/addEntrySheet";
import { AddToListSheet } from "../addToList/addToListSheet";
import { EntrySheet } from "../entrySheet/entrySheet";
import { FillDialog } from "../fillDialog/fillDialog";
import { MoveSheet } from "../moveSheet/moveSheet";

interface PlanSheetsProps {
  sheet: PlanSheet;
  plan: MealPlanInfo;
  entries: EntryIndex;
  range: DateRange;
  listRange: DateRange;
  actions: ReturnType<typeof useEntryActions>;
  onSheet: (sheet: PlanSheet) => void;
}

/** The page keeps only which sheet is open */
export const PlanSheets: FC<PlanSheetsProps> = ({ sheet, plan, entries, range, listRange, actions, onSheet }) => {
  const close = () => onSheet(null);
  const slotOf = (slotId: string) => plan.slots.find((slot) => slot.id === slotId);

  switch (sheet?.type) {
    case "menu": {
      const { entry } = sheet;
      // Stays open after a failure, so an unsaved note is kept
      const closeAfter = (action: Promise<boolean>) => void action.then((done) => done && close());
      return (
        <EntrySheet
          entry={entry}
          slot={slotOf(entry.slotId)}
          isShared={plan.household !== null}
          onReroll={() => closeAfter(actions.reroll(entry))}
          onSaveCopy={actions.saveCopy}
          onClear={() => closeAfter(actions.clear(entry))}
          onSaveDetails={(details) => closeAfter(actions.saveDetails(entry, details))}
          isPending={actions.isPending}
          onSwap={() => onSheet({ type: "add", place: { date: entry.date, slotId: entry.slotId }, replaces: entry })}
          onMove={() => onSheet({ type: "move", entry })}
          onClose={close}
        />
      );
    }
    case "add":
      return <AddEntrySheet place={sheet.place} slot={slotOf(sheet.place.slotId)} isShared={plan.household !== null} suggestsUseUp={plan.useUpIngredients} isSwap={sheet.replaces !== undefined} isPending={actions.isPending} onPlace={(content) => actions.place(sheet.place, content)} onClose={close} />;
    case "move":
      return <MoveSheet entry={sheet.entry} today={plan.today} slots={plan.slots} entries={entries} range={range} isPending={actions.isPending} onMove={(place) => actions.move(sheet.entry, place)} onClose={close} />;
    case "fill":
      return <FillDialog range={sheet.range} isPending={actions.isPending} onFill={(range, regenerate) => actions.fill(range, regenerate)} onClose={close} />;
    case "list":
      return <AddToListSheet initialRange={listRange} today={plan.today} slots={plan.slots} onClose={close} />;
    default:
      return null;
  }
};
