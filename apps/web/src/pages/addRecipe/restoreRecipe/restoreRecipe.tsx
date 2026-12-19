import type { FC } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import { Button, ListBox, Select } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { useAuth } from "../../../contexts/authContext";
import {
  backupRecipe,
  formatBackupLabel,
  getBackupedRecipes,
  mergeBackup,
  recoverRecipe,
} from "../../../utils/recipeUtils/recoverRecipeUtil";

interface RestoreRecipeProps {
  setRecipe: (recipe: RecipeDraft) => void;
  recipe: RecipeDraft;
  /** The saved recipe being edited; a new one has none */
  recipeId?: string;
  /** Read when the editor goes away: whether there are changes that were not saved, worth a backup */
  hasUnsavedChanges: () => boolean;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/**
 * Backs up the draft when the editor goes away with unsaved changes (the page closing included), and offers
 * the backups of the same account that fit: of this saved recipe, or of new recipes for a new one.
 */
export const RestoreRecipe: FC<RestoreRecipeProps> = ({
  setRecipe,
  recipe,
  recipeId,
  hasUnsavedChanges,
  isOpen,
  onOpenChange,
}) => {
  const { t } = useTranslation(["editor", "common"]);
  const userId = useAuth().user?.id;
  const [backupRecipes] = useState(() => (userId ? getBackupedRecipes(userId, recipeId ?? null) : []));
  const [selectedId, setSelectedId] = useState<string>();

  const recipeRef = useRef(recipe);
  const backUpRef = useRef(() => {});

  useEffect(() => {
    backUpRef.current = () => {
      if (userId && recipeRef.current.title && hasUnsavedChanges()) backupRecipe(userId, recipeId ?? null, recipeRef.current);
    };
  });

  useEffect(() => {
    // Leaving with unsaved changes is asked about by the editor
    const handleBeforeUnload = () => backUpRef.current();
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      backUpRef.current();
    };
  }, []);

  useEffect(() => {
    recipeRef.current = recipe;
  }, [recipe]);

  const handleConfirm = () => {
    if (selectedId) {
      const foundRecipe = userId ? recoverRecipe(userId, selectedId) : undefined;
      if (foundRecipe) {
        setRecipe(mergeBackup(recipe, foundRecipe));
        onOpenChange(false);
      }
    }
  };

  if (backupRecipes.length <= 0) return <></>;
  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t("restore.title")}
    >
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        <p className="hint">{t("restore.hint")}</p>
        <Select
          aria-label={t("restore.select")}
          placeholder={t("restore.select")}
          onChange={(key) => setSelectedId(key === null ? undefined : String(key))}
        >
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {backupRecipes.map((backup) => {
                const label = formatBackupLabel(backup);
                return (
                  <ListBox.Item key={backup.id} id={backup.id} textValue={label}>
                    {label}
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                );
              })}
            </ListBox>
          </Select.Popover>
        </Select>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={() => onOpenChange(false)} />
        <Button
          variant="primary"
          isDisabled={selectedId === undefined}
          onPress={handleConfirm}
        >
          {t("restore.confirm")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
