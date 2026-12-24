import type { FC } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import { useOverlayState } from "@heroui/react";
import { FileInput, History } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "../../../components/menuSheet/menuSheet";
import { RestoreDialog } from "./restoreDialog";
import { useRecipeBackups } from "./useRecipeBackups";

interface EditorMenuProps {
  setRecipe: (recipe: RecipeDraft) => void;
  /** The draft as typed so far, text in an open sheet included */
  recipe: RecipeDraft;
  /** The saved recipe being edited; a new one has none */
  recipeId?: string;
  /** Read when the editor goes away: whether there are changes that were not saved, worth a backup */
  hasUnsavedChanges: () => boolean;
  onImport: () => void;
  /** No button (in the JSON view); the draft is backed up all the same */
  isHidden?: boolean;
}

/** The ⋯ of the editor: import a recipe, and restore a backed up draft while there is one that would change the form. */
export const EditorMenu: FC<EditorMenuProps> = ({ setRecipe, recipe, recipeId, hasUnsavedChanges, onImport, isHidden }) => {
  const { t } = useTranslation("editor");
  const dialog = useOverlayState();
  const { backups, restore } = useRecipeBackups({ recipe, recipeId, hasUnsavedChanges, setRecipe });

  if (isHidden) return null;
  return (
    <>
      <MenuSheet
        label={t("page.menu")}
        items={[
          { id: "import", title: t("page.importTitle"), icon: <FileInput />, onPress: onImport },
          ...(backups.length > 0 ? [{ id: "restore", title: t("restore.title"), icon: <History />, opensMore: true, onPress: dialog.open }] : []),
        ]}
      />
      <RestoreDialog isOpen={dialog.isOpen} onOpenChange={dialog.setOpen} backups={backups} onRestore={restore} />
    </>
  );
};
