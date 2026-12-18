import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { ArrowRight, ExternalLink, RefreshCw, Search, Trash2 } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { ProfileLink } from "../../../components/profileLink/profileLink";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { entryFacts } from "../utils/entryFacts";
import { entryAddedBy, entrySubtitle } from "../utils/entrySubtitle";
import { fullDayLabel } from "../utils/planDates";
import { slotLabel } from "../utils/planEntries";
import { MenuRow } from "./menuRow";

interface EntrySheetProps {
  entry: MealPlanEntry;
  slot: MealPlanSlot | undefined;
  isShared: boolean;
  onReroll: () => void;
  onSwap: () => void;
  onMove: () => void;
  onClear: () => void;
  onClose: () => void;
}

/** What can be done with an entry: open its recipe, re-roll it (when a rule filled it), pick another, move it or clear the slot. */
export const EntrySheet: FC<EntrySheetProps> = ({ entry, slot, isShared, onReroll, onSwap, onMove, onClear, onClose }) => {
  const { t } = useTranslation("mealPlan");
  const navigate = useNavigate();
  const subtitle = entrySubtitle(entry, isShared);
  const addedBy = entryAddedBy(entry, isShared);
  const facts = entryFacts(entry);
  const title = `${fullDayLabel(entry.date)}${slot ? ` · ${slotLabel(slot)}` : ""}`;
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
        <Card className="list-card">
          {entry.available && entry.recipeId && <MenuRow icon={<ExternalLink />} title={t("entrySheet.open")} onPress={() => void navigate(`/recipe/${entry.recipeId}`)} />}
          {entry.source.type === "rule" && <MenuRow icon={<RefreshCw />} title={t("entrySheet.reroll")} description={t("entrySheet.rerollHint")} onPress={onReroll} />}
          <MenuRow icon={<Search />} title={t("entrySheet.swap")} description={t("entrySheet.swapHint")} onPress={onSwap} />
          <MenuRow icon={<ArrowRight />} title={t("entrySheet.move")} onPress={onMove} />
          <MenuRow isDanger icon={<Trash2 />} title={t("entrySheet.clear")} description={t("entrySheet.clearHint")} onPress={onClear} />
        </Card>
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
