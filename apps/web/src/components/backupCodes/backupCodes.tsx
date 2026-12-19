import type { FC } from "react";
import { Button } from "@heroui/react";
import { Copy, Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BACKUP_CODES_FILE, backupCodesText } from "../../utils/auth/twoFactorSetup";
import { copyText } from "../../utils/clipboard";
import { saveBlob } from "../../utils/download/saveBlob";

interface BackupCodesProps {
  codes: string[];
}

/** The backup codes in a grid, with buttons to save them (they are shown once). */
export const BackupCodes: FC<BackupCodesProps> = ({ codes }) => {
  const { t } = useTranslation("settings");
  const text = backupCodesText(codes);
  return (
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-2 gap-2" aria-label={t("twoFactorSetup.backupTitle")}>
        {codes.map((code) => (
          <li key={code} className="code-tile">{code}</li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onPress={() => saveBlob(new Blob([text], { type: "text/plain" }), BACKUP_CODES_FILE)}>
          <Download />
          {t("twoFactorSetup.download")}
        </Button>
        <Button
          variant="secondary"
          onPress={() => void copyText(text, { success: t("twoFactorSetup.copied"), failure: t("twoFactorSetup.copyFailed") })}
        >
          <Copy />
          {t("twoFactorSetup.copy")}
        </Button>
      </div>
    </div>
  );
};
