import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { Card, ListBox } from "@heroui/react";
import { recipeVisibilities } from "@risu/shared/recipe";
import { CalendarPlus, Check, Copy, Eye, FileJson, Flag, Library, Link2, Printer, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChoiceSheet } from "../../../components/choiceSheet/choiceSheet";
import { LabelOptions } from "../../../components/labelOptions/labelOptions";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { useLabels } from "../../../hooks/useLabels";
import { useToastAction } from "../../../hooks/useToastAction";
import { wasLoggedRecently, wasLoggedToday } from "../../../utils/recipeUtils/cookedToday";
import { AddToCollectionSheet } from "../../collections/addToCollection/addToCollectionSheet";
import { ShareDialog } from "../../sharing/shareDialog";
import { AddToMealPlanSheet } from "../addToMealPlan/addToMealPlanSheet";
import { useRecipeCommunity } from "../community/useRecipeCommunity";
import { requestPrint } from "../print/printRequest";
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
 * The sheet behind the recipe's ⋯ button: the viewer's labels as quick toggles, then rows (mark as cooked, meal plan,
 * collections, share, a copy, print, export, who can see it) and the red delete (own) or report (others' public) row.
 * Only the rows the viewer may use are shown.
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
        <ResponsiveDialog.Body className="flex flex-col gap-4 pt-2">
          {(isOwner || recipe.saved || isOthersHousehold) && labels.length > 0 && (
            <LabelOptions
              title={t("actions.labels")}
              isQuick
              labels={labels}
              value={actions.labelIds}
              isDisabled={actions.isPending}
              onChange={(ids) => void actions.changeLabels(ids)}
            />
          )}
          <Card className="list-card">
            <ListBox aria-label={t("actions.more")}>
              <SettingsRow
                id="cooked"
                icon={<Check />}
                title={isJustCooked ? t("cooked.logged") : t("actions.markCooked")}
                end={!isJustCooked && wasLoggedToday(recipe.id) && <span className="row-value">{t("cooked.today")}</span>}
                hideChevron
                isDisabled={cooked.isPending || isJustCooked}
                onPress={then(() => void cooked.run(onCooked, { failure: t("cooked.failed") }))}
              />
              <SettingsRow id="mealPlan" icon={<CalendarPlus />} title={t("addToPlan.menuRow")} onPress={then(() => setSheet("plan"))} />
              <SettingsRow id="collections" icon={<Library />} title={t("community:addToCollection.menuRow")} onPress={then(() => setSheet("collections"))} />
              {isOwner && <SettingsRow id="share" icon={<Link2 />} title={t("actions.share")} hideChevron onPress={then(() => setSheet("share"))} />}
              {(isOwner || isOthersPublic || isOthersHousehold) && (
                <SettingsRow id="copy" icon={<Copy />} title={t("actions.duplicate")} hideChevron isDisabled={community.isPending} onPress={then(() => void community.copy())} />
              )}
              <SettingsRow id="print" icon={<Printer />} title={t("print.menuRow")} hideChevron onPress={then(requestPrint)} />
              {isOwner && <SettingsRow id="export" icon={<FileJson />} title={t("actions.export")} hideChevron onPress={actions.exportJson} />}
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
            </ListBox>
          </Card>
          {(isOwner || isOthersPublic) && (
            <Card className="list-card">
              <ListBox aria-label={isOwner ? t("actions.delete") : t("community.report")}>
                {isOwner
                  ? <SettingsRow id="delete" variant="danger" icon={<Trash2 />} title={t("actions.delete")} onPress={onDelete} />
                  : <SettingsRow id="report" variant="danger" icon={<Flag />} title={t("community.report")} onPress={onReport} />}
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
