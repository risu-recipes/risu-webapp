import type { FC } from "react";
import { Card } from "@heroui/react";
import { CircleCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BackupCodes } from "../../../components/backupCodes/backupCodes";

interface BackupStepProps {
  codes: string[];
}

/** The last step, once two-factor is on: the backup codes, to copy or download before leaving the page. */
export const BackupStep: FC<BackupStepProps> = ({ codes }) => {
  const { t } = useTranslation("settings");
  return (
    <>
      <p className="text-accent-ink flex items-center gap-2 text-sm font-semibold" role="status">
        <CircleCheck className="size-4" aria-hidden />
        {t("twoFactorSetup.enabled")}
      </p>
      <Card className="gap-3">
        <h2 className="section-title">{t("twoFactorSetup.backupTitle")}</h2>
        <p className="hint">{t("twoFactorSetup.backupText")}</p>
        <BackupCodes codes={codes} />
      </Card>
    </>
  );
};
