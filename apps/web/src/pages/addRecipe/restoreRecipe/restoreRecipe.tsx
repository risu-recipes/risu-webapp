import type { FC } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import { Button, ListBox, Select } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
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
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export const RestoreRecipe: FC<RestoreRecipeProps> = ({
  setRecipe,
  recipe,
  isOpen,
  onOpenChange,
}) => {
  const { t } = useTranslation(["editor", "common"]);
  const [backupRecipes] = useState(getBackupedRecipes);
  const [selectedId, setSelectedId] = useState<string>();

  const recipeRef = useRef(recipe);

  useEffect(() => {
    // Leaving with unsaved changes is asked about by the editor
    const handleBeforeUnload = () => {
      if (recipeRef.current.title) {
        backupRecipe(recipeRef.current);
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (recipeRef.current.title) {
        backupRecipe(recipeRef.current);
      }
    };
  }, []);

  useEffect(() => {
    recipeRef.current = recipe;
  }, [recipe]);

  const handleConfirm = () => {
    if (selectedId) {
      const foundRecipe = recoverRecipe(selectedId);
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
        <Button variant="secondary" onPress={() => onOpenChange(false)}>
          {t("common:actions.cancel")}
        </Button>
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
