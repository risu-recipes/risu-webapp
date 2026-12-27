import type { FC } from "react";
import type { RecipeDraft } from "@/models/recipe";
import type { BackupOrigin } from "@/utils/recipeUtils/recipeBackups";
import { Button, useOverlayState } from "@heroui/react";
import { History, Import } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RestoreDialog } from "./restoreDialog";
import { useRecipeBackups } from "./useRecipeBackups";

interface EditorActionsProps {
  /** `origin` holds the id a save was tried with and the version the draft is an edit of */
  onRestore: (recipe: RecipeDraft, origin: BackupOrigin) => void;
  /** Includes text in an open sheet */
  recipe: RecipeDraft;
  /** New recipes have none */
  recipeId?: string;
  /** Id a new recipe is saved with; kept in the backup */
  createId: string;
  /** Saved version the draft edits; kept in the backup */
  baseUpdatedAt?: string;
  /** Read on unmount: whether unsaved changes need a backup */
  hasUnsavedChanges: () => boolean;
  onImport: () => void;
  /** No buttons (JSON view); still backs up */
  isHidden?: boolean;
  /** While saving, as a form change would be lost */
  isDisabled?: boolean;
}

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
