import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button, Card, Label, ListBox, TextArea, TextField } from "@heroui/react";
import { maxEntryNoteLength } from "@risu/shared/mealPlan";
import { ArrowRight, ExternalLink, RefreshCw, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { ProfileLink } from "../../../components/profileLink/profileLink";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { ServingsField } from "../../../components/servingsField/servingsField";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { entryFacts } from "../utils/entryFacts";
import { entryAddedBy, entrySubtitle } from "../utils/entrySubtitle";
import { fullDayLabel } from "../utils/planDates";
import { slotLabel } from "../utils/planEntries";

interface EntrySheetProps {
  entry: MealPlanEntry;
  slot: MealPlanSlot | undefined;
  isShared: boolean;
  onReroll: () => void;
  onSwap: () => void;
  onMove: () => void;
  onClear: () => void;
  /** Saves the servings to shop for (null: the recipe's own) and the note */
  onSaveDetails: (details: { servings: number | null; note: string }) => void;
  isPending: boolean;
  onClose: () => void;
}

/**
 * What can be done with an entry: open its recipe, re-roll it (when a rule filled it), pick another, move it or clear the slot.
 * Its servings (what the shopping list starts at) and note can be changed here too.
 */
export const EntrySheet: FC<EntrySheetProps> = ({ entry, slot, isShared, onReroll, onSwap, onMove, onClear, onSaveDetails, isPending, onClose }) => {
  const { t } = useTranslation("mealPlan");
  const navigate = useNavigate();
  const subtitle = entrySubtitle(entry, isShared);
  const addedBy = entryAddedBy(entry, isShared);
  const facts = entryFacts(entry);
  const title = `${fullDayLabel(entry.date)}${slot ? ` · ${slotLabel(slot)}` : ""}`;
  const recipeServings = entry.recipe?.servings;
  const [servings, setServings] = useState(entry.servings ?? recipeServings ?? null);
  const [note, setNote] = useState(entry.note);
  // Servings equal to the recipe's own stay null, so the entry follows the recipe if that changes
  const servingsToSave = servings === recipeServings ? null : servings;
  const isChanged = servingsToSave !== entry.servings || note.trim() !== entry.note;
  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={title}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          {entry.recipe && entry.recipeId && <RecipePhoto recipe={{ id: entry.recipeId, title: entry.title, hasCover: entry.recipe.hasCover, imageVersion: entry.recipe.imageVersion }} className="rounded-card size-16" />}
          <div className="min-w-0">
            <p className="row-title">{entry.title}</p>
            {facts && <p className="hint">{facts}</p>}
            {addedBy ? (
              <p className="hint">
                <Trans t={t} i18nKey="entry.addedByLink" values={{ name: addedBy.displayName }} components={{ person: <ProfileLink userId={addedBy.userId} username={addedBy.username} /> }} />
              </p>
            ) : (
              subtitle && <p className="hint">{subtitle}</p>
            )}
          </div>
        </div>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveDetails({ servings: servingsToSave, note: note.trim() });
          }}
        >
          {servings !== null && (
            <div className="flex items-center justify-between gap-3">
              <span className="row-title">{t("entrySheet.servings")}</span>
              <ServingsField label={t("entrySheet.servings")} servings={servings} onChange={setServings} />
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
            {entry.available && entry.recipeId && <SettingsRow id="open" icon={<ExternalLink />} title={t("entrySheet.open")} onPress={() => void navigate(`/recipe/${entry.recipeId}`)} />}
            {entry.source.type === "rule" && <SettingsRow id="reroll" icon={<RefreshCw />} title={t("entrySheet.reroll")} description={t("entrySheet.rerollHint")} onPress={onReroll} />}
            <SettingsRow id="swap" icon={<Search />} title={t("entrySheet.swap")} description={t("entrySheet.swapHint")} onPress={onSwap} />
            <SettingsRow id="move" icon={<ArrowRight />} title={t("entrySheet.move")} onPress={onMove} />
            <SettingsRow id="clear" variant="danger" icon={<Trash2 />} title={t("entrySheet.clear")} description={t("entrySheet.clearHint")} onPress={onClear} />
          </ListBox>
        </Card>
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
