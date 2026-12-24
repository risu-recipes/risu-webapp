import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { EntryContent, Place } from "../useEntryActions";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { getSuggestions } from "../../../api/mealPlan";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { useAsync } from "../../../hooks/useAsync";
import { fullDayLabel } from "../utils/planDates";
import { slotLabel } from "../utils/planEntries";
import { RecipePicker } from "./recipePicker";
import { TextEntryForm } from "./textEntryForm";

interface AddEntrySheetProps {
  place: Place;
  slot: MealPlanSlot | undefined;
  /** A household plan */
  isShared: boolean;
  /** The plan uses up ingredients: recipes that use up what the days before buy come first */
  suggestsUseUp: boolean;
  /** The slot already holds something; the pick replaces it */
  isSwap: boolean;
  isPending: boolean;
  /** Answers whether it worked; the sheet closes then */
  onPlace: (content: EntryContent) => Promise<boolean>;
  onClose: () => void;
}

type Source = "recipe" | "text";

/** Sheet to fill a slot: pick one of your recipes, or write the meal as text. */
export const AddEntrySheet: FC<AddEntrySheetProps> = ({ place, slot, isShared, suggestsUseUp, isSwap, isPending, onPlace, onClose }) => {
  const { t } = useTranslation("mealPlan");
  const [source, setSource] = useState<Source>("recipe");
  // Loaded once while the sheet is open, whatever the picker shows
  const loadSuggestions = useCallback(() => (suggestsUseUp ? getSuggestions(place.date) : Promise.resolve({ suggestions: [] })), [suggestsUseUp, place.date]);
  const suggestions = useAsync(loadSuggestions);

  const choose = async (content: EntryContent) => {
    if (await onPlace(content)) onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t(isSwap ? "addSheet.swapTitle" : "addSheet.title", { date: fullDayLabel(place.date), slot: slot ? slotLabel(slot) : "" })}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <SegmentedControl
          label={t("addSheet.source")}
          value={source}
          onChange={setSource}
          options={[
            { id: "recipe", label: t("addSheet.recipe") },
            { id: "text", label: t("addSheet.text") },
          ]}
        />
        {source === "recipe" ? <RecipePicker suggestions={suggestsUseUp ? { list: suggestions.error === undefined ? suggestions.data?.suggestions : [] } : undefined} isShared={isShared} isPending={isPending} onPick={(recipeId) => void choose({ recipeId })} /> : <TextEntryForm isPending={isPending} onSubmit={(title) => void choose({ title })} />}
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
