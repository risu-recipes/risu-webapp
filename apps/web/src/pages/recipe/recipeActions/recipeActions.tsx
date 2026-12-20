import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { Card, ListBox } from "@heroui/react";
import { recipeVisibilities } from "@risu/shared/recipe";
import { CalendarPlus, Copy, FileJson, Flag, Library, Link2, Printer, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LabelOptions } from "../../../components/labelOptions/labelOptions";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { useLabels } from "../../../hooks/useLabels";
import { AddToCollectionSheet } from "../../collections/addToCollection/addToCollectionSheet";
import { ShareDialog } from "../../sharing/shareDialog";
import { AddToMealPlanSheet } from "../addToMealPlan/addToMealPlanSheet";
import { useRecipeCommunity } from "../community/useRecipeCommunity";
import { requestPrint } from "../print/printRequest";
import { useRecipeActions } from "./useRecipeActions";

interface RecipeActionsProps {
  recipe: Recipe;
  /** Only the owner changes who can see the recipe, exports it or deletes it. */
  isOwner: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
  onDelete: () => void;
  onReport: () => void;
}

/** The sheet behind the recipe's ⋮ button: visibility, the viewer's labels, copy (others' public and household recipes) and report (others' public ones), meal plan, collections, share, a copy, print, export and delete. */
export const RecipeActions: FC<RecipeActionsProps> = ({ recipe, isOwner, isOpen, onOpenChange, onChanged, onDelete, onReport }) => {
  const { t } = useTranslation(["recipe", "common", "community"]);
  const { labels } = useLabels();
  const actions = useRecipeActions(recipe, onChanged);
  const community = useRecipeCommunity(recipe, onChanged);
  const isOthersPublic = !isOwner && recipe.visibility === "public";
  // Household members treat each other's household recipes like public ones, except for saving and reporting
  const isOthersHousehold = !isOwner && recipe.visibility === "household";
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isCollectionsOpen, setIsCollectionsOpen] = useState(false);
  const [isPlanOpen, setIsPlanOpen] = useState(false);

  return (
    <>
      <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={recipe.title}>
        <ResponsiveDialog.Body className="flex flex-col gap-5">
          {isOwner && (
            <div className="flex flex-col gap-2">
              <p className="section-label">{t("actions.visibility")}</p>
              <SegmentedControl
                label={t("actions.visibility")}
                options={recipeVisibilities.map((id) => ({ id, label: t(`common:visibility.${id}`) }))}
                value={recipe.visibility}
                isDisabled={actions.isPending}
                onChange={(visibility) => void actions.changeVisibility(visibility)}
              />
              <p className="hint">{t(`actions.visibilityHint.${recipe.visibility}`)}</p>
            </div>
          )}
          {(isOwner || recipe.saved || isOthersHousehold) && labels.length > 0 && (
            <LabelOptions
              title={t("actions.labels")}
              labels={labels}
              value={actions.labelIds}
              isDisabled={actions.isPending}
              onChange={(ids) => void actions.changeLabels(ids)}
            />
          )}
          {(isOthersPublic || isOthersHousehold) && (
            <Card className="list-card">
              <ListBox aria-label={t("actions.more")}>
                <SettingsRow
                  id="copy"
                  icon={<Copy />}
                  title={t("community.copy")}
                  description={t("community.copyHint")}
                  isDisabled={community.isPending}
                  onPress={() => {
                    onOpenChange(false);
                    void community.copy();
                  }}
                />
                {isOthersPublic && <SettingsRow id="report" variant="danger" icon={<Flag />} title={t("community.report")} onPress={onReport} />}
              </ListBox>
            </Card>
          )}
          <Card className="list-card">
            <ListBox aria-label={t("actions.more")}>
              <SettingsRow
                id="mealPlan"
                icon={<CalendarPlus />}
                title={t("addToPlan.menuRow")}
                onPress={() => {
                  onOpenChange(false);
                  setIsPlanOpen(true);
                }}
              />
              <SettingsRow
                id="collections"
                icon={<Library />}
                title={t("community:addToCollection.menuRow")}
                onPress={() => {
                  onOpenChange(false);
                  setIsCollectionsOpen(true);
                }}
              />
              {isOwner && (
                <SettingsRow
                  id="share"
                  icon={<Link2 />}
                  title={t("actions.share")}
                  description={t("actions.shareHint")}
                  onPress={() => {
                    onOpenChange(false);
                    setIsShareOpen(true);
                  }}
                />
              )}
              {isOwner && (
                <SettingsRow
                  id="duplicate"
                  icon={<Copy />}
                  title={t("actions.duplicate")}
                  description={t("actions.duplicateHint")}
                  isDisabled={community.isPending}
                  onPress={() => {
                    onOpenChange(false);
                    void community.copy();
                  }}
                />
              )}
              <SettingsRow
                id="print"
                icon={<Printer />}
                title={t("print.menuRow")}
                onPress={() => {
                  onOpenChange(false);
                  requestPrint();
                }}
              />
              {isOwner && <SettingsRow id="export" icon={<FileJson />} title={t("actions.export")} onPress={actions.exportJson} />}
              {isOwner && <SettingsRow id="delete" variant="danger" icon={<Trash2 />} title={t("actions.delete")} onPress={onDelete} />}
            </ListBox>
          </Card>
        </ResponsiveDialog.Body>
      </ResponsiveDialog>
      <ShareDialog recipeId={recipe.id} isOpen={isShareOpen} onOpenChange={setIsShareOpen} />
      <AddToMealPlanSheet recipeId={recipe.id} isOpen={isPlanOpen} onOpenChange={setIsPlanOpen} />
      <AddToCollectionSheet recipeId={recipe.id} save={isOthersPublic || (!isOwner && recipe.saved) ? { saved: recipe.saved, onChanged } : undefined} isOpen={isCollectionsOpen} onOpenChange={setIsCollectionsOpen} />
    </>
  );
};
