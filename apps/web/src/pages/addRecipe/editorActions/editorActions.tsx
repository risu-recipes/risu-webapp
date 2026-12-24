import type { FC } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import { Button, useOverlayState } from "@heroui/react";
import { History, Import } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RestoreDialog } from "./restoreDialog";
import { useRecipeBackups } from "./useRecipeBackups";

interface EditorActionsProps {
  setRecipe: (recipe: RecipeDraft) => void;
  /** The draft as typed so far, text in an open sheet included */
  recipe: RecipeDraft;
  /** The saved recipe being edited; a new one has none */
  recipeId?: string;
  /** Read when the editor goes away: whether there are changes that were not saved, worth a backup */
  hasUnsavedChanges: () => boolean;
  onImport: () => void;
  /** No buttons (in the JSON view); the draft is backed up all the same */
  isHidden?: boolean;
}

/** At the end of the editor's header: import a recipe, and restore a backed up draft while there is one that would change the form. */
export const EditorActions: FC<EditorActionsProps> = ({ setRecipe, recipe, recipeId, hasUnsavedChanges, onImport, isHidden }) => {
  const { t } = useTranslation("editor");
  const dialog = useOverlayState();
  const { backups, restore } = useRecipeBackups({ recipe, recipeId, hasUnsavedChanges, setRecipe });

  if (isHidden) return null;
  return (
    <>
      <div className="flex">
        {backups.length > 0 && (
          <Button isIconOnly variant="ghost" aria-label={t("restore.title")} onPress={dialog.open}>
            <History />
          </Button>
        )}
        <Button isIconOnly variant="ghost" aria-label={t("page.importTitle")} onPress={onImport}>
          <Import />
        </Button>
      </div>
      <RestoreDialog isOpen={dialog.isOpen} onOpenChange={dialog.setOpen} backups={backups} onRestore={restore} />
    </>
  );
};
