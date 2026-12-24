import type { FC } from "react";
import type { BackupSummary } from "../../../utils/recipeUtils/recoverRecipeUtil";
import { Button, ListBox, Select } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { formatBackupLabel } from "../../../utils/recipeUtils/recoverRecipeUtil";

interface RestoreDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  backups: BackupSummary[];
  /** Puts the backup into the form; false when it is gone */
  onRestore: (id: string) => boolean;
}

/** Chooses one of the backed up drafts to put into the form. */
export const RestoreDialog: FC<RestoreDialogProps> = ({ isOpen, onOpenChange, backups, onRestore }) => {
  const { t } = useTranslation(["editor", "common"]);
  const [selectedId, setSelectedId] = useState<string>();

  const confirm = () => {
    if (!selectedId || !onRestore(selectedId)) return;
    setSelectedId(undefined);
    onOpenChange(false);
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("restore.title")}>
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
              {backups.map((backup) => {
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
      <ResponsiveDialog.Footer className="footer-split">
        <ResponsiveDialog.Cancel onPress={() => onOpenChange(false)} />
        <Button variant="primary" isDisabled={selectedId === undefined} onPress={confirm}>
          {t("restore.confirm")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
