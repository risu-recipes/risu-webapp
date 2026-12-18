import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { BackupCodes } from "../../../../components/backupCodes/backupCodes";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";

interface BackupCodesDialogProps {
  /** The codes to show; the dialog is open while there are some */
  codes: string[] | null;
  onClose: () => void;
}

/** Shows freshly made backup codes, once. */
export const BackupCodesDialog: FC<BackupCodesDialogProps> = ({ codes, onClose }) => {
  const { t } = useTranslation("settings");
  return (
    <ResponsiveDialog isOpen={codes !== null} onOpenChange={(open) => !open && onClose()} title={t("twoFactor.newCodesShown")}>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        <p className="hint">{t("twoFactor.newCodesShownText")}</p>
        {codes && <BackupCodes codes={codes} />}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button variant="primary" onPress={onClose}>
          {t("twoFactor.done")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
