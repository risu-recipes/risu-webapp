import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { Card, ListBox } from "@heroui/react";
import { recipeVisibilities } from "@risu/shared/recipe";
import { BookmarkX, CalendarPlus, Check, Copy, Eye, FileJson, Flag, Library, Printer, Share2, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AddToCollectionSheet } from "@/components/collection/addToCollection/addToCollectionSheet";
import { ChoiceSheet } from "@/components/dialogs/choiceSheet/choiceSheet";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { ShareDialog } from "@/components/links/shareLinks/shareDialog";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { LabelOptions } from "@/components/recipe/labelOptions/labelOptions";
import { useLabels } from "@/hooks/useLabels";
import { useToastAction } from "@/hooks/useToastAction";
import { wasLoggedRecently, wasLoggedToday } from "@/utils/recipeUtils/cookedToday";
import { AddToMealPlanSheet } from "../addToMealPlan/addToMealPlanSheet";
import { useRecipeCommunity } from "../community/useRecipeCommunity";
import { requestPrint } from "../print/printRequest";
import { ActionTile } from "./actionTile";
import { useRecipeActions } from "./useRecipeActions";

interface RecipeActionsProps {
  recipe: Recipe;
  /** Only the owner changes who can see the recipe, shares, exports or deletes it. */
  isOwner: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
  /** Logs the recipe as cooked now */
  onCooked: () => Promise<void>;
  onDelete: () => void;
  onReport: () => void;
}

type Sheet = "share" | "collections" | "plan" | "visibility";

/**
 * The sheet behind the recipe's ⋯ button: the daily actions as tiles (cooked, meal plan, collections, share), the viewer's
 * labels, then rows (who can see it, a copy, print, export) and at the end the red rows: delete (own), or remove (saved)
 * and report (others' public). Only what the viewer may use is shown.
 */
export const RecipeActions: FC<RecipeActionsProps> = ({ recipe, isOwner, isOpen, onOpenChange, onChanged, onCooked, onDelete, onReport }) => {
  const { t } = useTranslation(["recipe", "common", "community"]);
  const { labels } = useLabels();
  const actions = useRecipeActions(recipe, onChanged);
  const community = useRecipeCommunity(recipe, onChanged);
  const cooked = useToastAction();
  // Read again whenever the sheet opens; marked here or in cooking mode, it stays off for an hour
  const isJustCooked = wasLoggedRecently(recipe.id);
  const isOthersPublic = !isOwner && recipe.visibility === "public";
  // Household members treat each other's household recipes like public ones, except for saving and reporting
  const isOthersHousehold = !isOwner && recipe.visibility === "household";
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const sheetProps = (name: Sheet) => ({ isOpen: sheet === name, onOpenChange: (open: boolean) => setSheet(open ? name : null) });

  /** Closes this sheet first, then does the thing (often opening another sheet) */
  const then = (action: () => void) => () => {
    onOpenChange(false);
    action();
  };

  return (
    <>
      <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={recipe.title} isTitleHidden>
        <ResponsiveDialog.Body className="flex flex-col gap-5 pt-2">
          <div role="group" aria-label={t("actions.daily")} className="action-tiles">
            <ActionTile
              icon={<Check />}
              title={isJustCooked ? t("actions.cooked") : t("actions.cookedIt")}
              note={!isJustCooked && wasLoggedToday(recipe.id) ? t("cooked.today") : undefined}
              isDisabled={cooked.isPending || isJustCooked}
              onPress={then(() => void cooked.run(onCooked, { failure: t("cooked.failed") }))}
            />
            <ActionTile icon={<CalendarPlus />} title={t("actions.plan")} onPress={then(() => setSheet("plan"))} />
            <ActionTile icon={<Library />} title={t("actions.collect")} onPress={then(() => setSheet("collections"))} />
            {isOwner && <ActionTile icon={<Share2 />} title={t("actions.share")} onPress={then(() => setSheet("share"))} />}
          </div>
          {(isOwner || recipe.saved || isOthersHousehold) && labels.length > 0 && (
            <LabelOptions
              title={t("actions.labels")}
              isOneLine
              labels={labels}
              value={actions.labelIds}
              isDisabled={actions.isPending}
              onChange={(ids) => void actions.changeLabels(ids)}
            />
          )}
          <Card className="list-card">
            <ListBox aria-label={t("actions.more")}>
              {isOwner && (
                <SettingsRow
                  id="visibility"
                  icon={<Eye />}
                  title={t("actions.visibilityRow")}
                  end={<span className="row-value">{t(`common:visibility.${recipe.visibility}`)}</span>}
                  isDisabled={actions.isPending}
                  onPress={then(() => setSheet("visibility"))}
                />
              )}
              {(isOwner || isOthersPublic || isOthersHousehold) && (
                <SettingsRow id="copy" icon={<Copy />} title={t("actions.duplicate")} hideChevron isDisabled={community.isPending} onPress={then(() => void community.copy())} />
              )}
              <SettingsRow id="print" icon={<Printer />} title={t("print.menuRow")} hideChevron onPress={then(requestPrint)} />
              {isOwner && <SettingsRow id="export" icon={<FileJson />} title={t("actions.export")} hideChevron onPress={actions.exportJson} />}
            </ListBox>
          </Card>
          {(isOwner || isOthersPublic || recipe.saved) && (
            <Card className="list-card">
              <ListBox aria-label={isOwner ? t("actions.delete") : isOthersPublic ? t("community.report") : t("unavailable.remove")}>
                {isOwner && <SettingsRow id="delete" variant="danger" icon={<Trash2 />} title={t("actions.delete")} onPress={onDelete} />}
                {!isOwner && recipe.saved && (
                  <SettingsRow id="unsave" variant="danger" icon={<BookmarkX />} title={t("unavailable.remove")} hideChevron isDisabled={actions.isPending} onPress={then(() => void actions.removeFromSaved())} />
                )}
                {isOthersPublic && <SettingsRow id="report" variant="danger" icon={<Flag />} title={t("community.report")} onPress={onReport} />}
              </ListBox>
            </Card>
          )}
        </ResponsiveDialog.Body>
      </ResponsiveDialog>
      <ShareDialog recipeId={recipe.id} {...sheetProps("share")} />
      <AddToMealPlanSheet recipeId={recipe.id} {...sheetProps("plan")} />
      <AddToCollectionSheet recipeId={recipe.id} save={isOthersPublic || (!isOwner && recipe.saved) ? { saved: recipe.saved, onChanged } : undefined} {...sheetProps("collections")} />
      {isOwner && (
        <ChoiceSheet
          {...sheetProps("visibility")}
          title={t("actions.visibility")}
          options={recipeVisibilities.map((id) => ({ id, label: t(`common:visibility.${id}`), description: t(`actions.visibilityHint.${id}`) }))}
          value={recipe.visibility}
          onChange={(visibility) => void actions.changeVisibility(visibility)}
        />
      )}
    </>
  );
};
