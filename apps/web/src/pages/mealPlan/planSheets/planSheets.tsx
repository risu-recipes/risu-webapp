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
import { futureRange } from "../utils/planRange";

interface PlanSheetsProps {
  sheet: PlanSheet;
  plan: MealPlanInfo;
  entries: EntryIndex;
  /** The days in view */
  range: DateRange;
  /** The days "add to shopping list" starts with */
  listRange: DateRange;
  actions: ReturnType<typeof useEntryActions>;
  onSheet: (sheet: PlanSheet) => void;
}

/** Whichever sheet is open on the plan page; the page keeps only which one. */
export const PlanSheets: FC<PlanSheetsProps> = ({ sheet, plan, entries, range, listRange, actions, onSheet }) => {
  const close = () => onSheet(null);
  const slotOf = (slotId: string) => plan.slots.find((slot) => slot.id === slotId);

  switch (sheet?.type) {
    case "menu": {
      const { entry } = sheet;
      const then = (action: () => Promise<boolean>) => () => void action().then(close);
      return (
        <EntrySheet
          entry={entry}
          slot={slotOf(entry.slotId)}
          isShared={plan.household !== null}
          onReroll={then(() => actions.reroll(entry))}
          onClear={then(() => actions.clear(entry))}
          onSaveDetails={(details) => void actions.saveDetails(entry, details).then((done) => done && close())}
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
      return <MoveSheet entry={sheet.entry} slots={plan.slots} entries={entries} range={range} isPending={actions.isPending} onMove={(place) => actions.move(sheet.entry, place)} onClose={close} />;
    case "fill":
      return <FillDialog range={futureRange(range, plan.today)} isPending={actions.isPending} onFill={(regenerate) => actions.fill(futureRange(range, plan.today) ?? range, regenerate)} onClose={close} />;
    case "list":
      return <AddToListSheet initialRange={listRange} today={plan.today} slots={plan.slots} onClose={close} />;
    default:
      return null;
  }
};
