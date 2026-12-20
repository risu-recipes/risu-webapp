import type { BackupSettings } from "@risu/shared/backup";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface AutoBackupSettingsProps {
  settings: BackupSettings;
}

/** What the server backs up on its own; only the configuration changes it, so this is read-only. */
export const AutoBackupSettings: FC<AutoBackupSettingsProps> = ({ settings }) => {
  const { t } = useTranslation("admin");
  return (
    <section className="flex flex-col gap-2">
      <p className="section-label px-1">{t("backups.automatic.title")}</p>
      <Card>
        <Card.Content className="flex flex-col gap-1">
          <p>{settings.daily ? t("backups.automatic.dailyOn", { count: settings.dailyKeep }) : t("backups.automatic.dailyOff")}</p>
          <p>{settings.keep > 0 ? t("backups.automatic.beforeUpdates", { count: settings.keep }) : t("backups.automatic.beforeUpdatesOff")}</p>
        </Card.Content>
      </Card>
      <p className="hint px-1">{t("backups.automatic.hint")}</p>
    </section>
  );
};
