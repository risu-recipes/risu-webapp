import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { Recipe } from "@risu/shared/recipe";
import type { FC } from "react";
import { Button, Card, Label, ListBox, TextArea, TextField } from "@heroui/react";
import { maxEntryNoteLength } from "@risu/shared/mealPlan";
import { ArrowRight, BookCheck, BookCopy, Dices, ExternalLink, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { useCommunityCopy } from "@/hooks/useCommunityCopy";
import { fullDayLabel } from "@/utils/dates/dayLabels";
import { scalingOf } from "@/utils/recipeUtils/ingredientAmount";
import { PlannedAmountField } from "../plannedAmountField/plannedAmountField";
import { entryRecipeOf } from "../utils/entryRecipe";
import { slotLabel } from "../utils/planEntries";
import { EntryHead } from "./entryHead";
import { UnsuitableNotice } from "./unsuitableNotice";

interface EntrySheetProps {
  entry: MealPlanEntry;
  slot: MealPlanSlot | undefined;
  isShared: boolean;
  onReroll: () => void;
  onSwap: () => void;
  onMove: () => void;
  onClear: () => void;
  /** Makes the plan's copy a recipe of the viewer */
  onSaveCopy: (copyId: string) => Promise<Pick<Recipe, "id">>;
  /** Saves the servings to shop for (null: the recipe's own) and the note */
  onSaveDetails: (details: { servings: number | null; note: string }) => void;
  isPending: boolean;
  onClose: () => void;
}

/** Re-roll is for entries a rule filled; the servings are what the shopping list starts at */
export const EntrySheet: FC<EntrySheetProps> = ({ entry, slot, isShared, onReroll, onSwap, onMove, onClear, onSaveCopy, onSaveDetails, isPending, onClose }) => {
  const { t } = useTranslation(["mealPlan", "communities"]);
  const navigate = useNavigate();
  const shown = entryRecipeOf(entry);
  const copy = useCommunityCopy(entry.copy?.myCopyId ?? null, () => onSaveCopy(entry.copy!.id));
  const title = `${fullDayLabel(entry.date)}${slot ? ` · ${slotLabel(slot)}` : ""}`;
  const recipeServings = entry.recipe?.servings ?? 0;
  const ownServings = scalingOf({ amount: recipeServings }).base;
  const [servings, setServings] = useState(entry.servings ?? ownServings);
  const [note, setNote] = useState(entry.note);
  // Servings equal to the recipe's own stay null, so the entry follows the recipe if that changes
  const servingsToSave = servings === ownServings ? null : servings;
  const isChanged = servingsToSave !== entry.servings || note.trim() !== entry.note;
  const amountLabel = t(recipeServings > 0 ? "entrySheet.servings" : "entrySheet.amount");
  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={title}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <EntryHead entry={entry} isShared={isShared} isSaved={copy.hasCopy} />
        <UnsuitableNotice people={entry.unsuitableFor} />
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveDetails({ servings: servingsToSave, note: note.trim() });
          }}
        >
          {shown && (
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="row-title block">{amountLabel}</span>
                {recipeServings === 0 && <span className="hint block">{t("entrySheet.noServings")}</span>}
              </span>
              <PlannedAmountField label={amountLabel} recipeServings={recipeServings} servings={servings} onChange={setServings} />
            </div>
          )}
          <TextField value={note} onChange={setNote} maxLength={maxEntryNoteLength}>
            <Label>{t("entrySheet.note")}</Label>
            <TextArea rows={2} placeholder={t("entrySheet.notePlaceholder")} />
          </TextField>
          {isChanged && (
            <Button type="submit" className="self-end" isPending={isPending}>
              {t("entrySheet.save")}
            </Button>
          )}
        </form>
        <Card className="list-card">
          <ListBox aria-label={title}>
            {shown && <SettingsRow id="open" icon={<ExternalLink />} title={t("entrySheet.open")} onPress={() => void navigate(shown.path)} />}
            {entry.copy && (
              <SettingsRow
                id="copy"
                icon={copy.hasCopy ? <BookCheck /> : <BookCopy />}
                title={t(copy.hasCopy ? "communities:copy.openButton" : "communities:copy.button")}
                description={copy.hasCopy ? undefined : t("entrySheet.copyHint")}
                hideChevron={!copy.hasCopy}
                isDisabled={copy.isPending}
                onPress={() => (copy.hasCopy ? copy.open() : void copy.save())}
              />
            )}
            {entry.source.type === "rule" && <SettingsRow id="reroll" icon={<Dices />} title={t("entrySheet.reroll")} description={t("entrySheet.rerollHint")} onPress={onReroll} />}
            <SettingsRow id="swap" icon={<Search />} title={t("entrySheet.swap")} description={t("entrySheet.swapHint")} onPress={onSwap} />
            <SettingsRow id="move" icon={<ArrowRight />} title={t("entrySheet.move")} onPress={onMove} />
            <SettingsRow id="clear" variant="danger" icon={<Trash2 />} title={t("entrySheet.clear")} onPress={onClear} />
          </ListBox>
        </Card>
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
