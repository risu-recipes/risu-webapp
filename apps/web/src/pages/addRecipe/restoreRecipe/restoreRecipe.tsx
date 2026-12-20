import type { FC } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import { Button, ListBox, Select, useOverlayState } from "@heroui/react";
import { History } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { useAuth } from "../../../contexts/authContext";
import {
  backupRecipe,
  changingBackups,
  formatBackupLabel,
  getBackupDrafts,
  listBackups,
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
  /** The restore button is disabled, e.g. in the JSON view */
  isDisabled?: boolean;
}

/**
 * Backs up the draft when the editor goes away with unsaved changes (the page closing included), and offers
 * the backups of the same account that fit: of this saved recipe, or of new recipes for a new one. Renders
 * the button that opens them, only while a backup would change the form.
 */
export const RestoreRecipe: FC<RestoreRecipeProps> = ({
  setRecipe,
  recipe,
  recipeId,
  hasUnsavedChanges,
  isDisabled,
}) => {
  const { t } = useTranslation(["editor", "common"]);
  const userId = useAuth().user?.id;
  const dialog = useOverlayState();
  const [stored] = useState(() => (userId ? getBackupDrafts(userId, recipeId ?? null) : []));
  // Follows the form: a backup that was just restored, or that matches what is typed, is no longer offered
  const backupRecipes = useMemo(() => listBackups(changingBackups(stored, recipe), recipeId ?? null), [stored, recipe, recipeId]);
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
        setSelectedId(undefined);
        dialog.close();
      }
    }
  };

  if (backupRecipes.length <= 0) return <></>;
  return (
    <>
      <Button isIconOnly variant="ghost" aria-label={t("page.restore")} isDisabled={isDisabled} onPress={dialog.open}>
        <History />
      </Button>
      <ResponsiveDialog isOpen={dialog.isOpen} onOpenChange={dialog.setOpen} title={t("restore.title")}>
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
          <ResponsiveDialog.Cancel onPress={dialog.close} />
          <Button
            variant="primary"
            isDisabled={selectedId === undefined}
            onPress={handleConfirm}
          >
            {t("restore.confirm")}
          </Button>
        </ResponsiveDialog.Footer>
      </ResponsiveDialog>
    </>
  );
};
