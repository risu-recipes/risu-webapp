import type { FC } from "react";
import type { RecipeDraft } from "@/models/recipe";
import type { BackupOrigin } from "@/utils/recipeUtils/recipeBackups";
import { Button, useOverlayState } from "@heroui/react";
import { History, Import } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RestoreDialog } from "./restoreDialog";
import { useRecipeBackups } from "./useRecipeBackups";

interface EditorActionsProps {
  /** Goes on with a backed up draft, with the id it was tried to be saved with and the version it is an edit of */
  onRestore: (recipe: RecipeDraft, origin: BackupOrigin) => void;
  /** The draft as typed so far, text in an open sheet included */
  recipe: RecipeDraft;
  /** The saved recipe being edited; a new one has none */
  recipeId?: string;
  /** What a new recipe is saved with; a backup keeps it */
  createId: string;
  /** The version of the saved recipe the draft is an edit of; a backup keeps it */
  baseUpdatedAt?: string;
  /** Read when the editor goes away: whether there are changes that were not saved, worth a backup */
  hasUnsavedChanges: () => boolean;
  onImport: () => void;
  /** No buttons (in the JSON view); the draft is backed up all the same */
  isHidden?: boolean;
  /** While saving, as a change of the form would be lost */
  isDisabled?: boolean;
}

/** At the end of the editor's header: import a recipe, and restore a backed up draft while there is one that would change the form. */
export const EditorActions: FC<EditorActionsProps> = ({ onRestore, recipe, recipeId, createId, baseUpdatedAt, hasUnsavedChanges, onImport, isHidden, isDisabled }) => {
  const { t } = useTranslation("editor");
  const dialog = useOverlayState();
  const { backups, restore } = useRecipeBackups({ recipe, recipeId, createId, baseUpdatedAt, hasUnsavedChanges, onRestore });

  if (isHidden) return null;
  return (
    <>
      <div className="flex">
        {backups.length > 0 && (
          <Button isIconOnly variant="ghost" isDisabled={isDisabled} aria-label={t("restore.title")} onPress={dialog.open}>
            <History />
          </Button>
        )}
        <Button isIconOnly variant="ghost" isDisabled={isDisabled} aria-label={t("page.importTitle")} onPress={onImport}>
          <Import />
        </Button>
      </div>
      <RestoreDialog isOpen={dialog.isOpen} onOpenChange={dialog.setOpen} backups={backups} onRestore={restore} />
    </>
  );
};
