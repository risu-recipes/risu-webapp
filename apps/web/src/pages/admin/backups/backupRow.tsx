import type { Backup } from "@risu/shared/backup";
import type { FC } from "react";
import { Chip } from "@heroui/react";
import { Download, History, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { backupDownloadUrl } from "@/api/backups";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";
import { formatDateTime } from "@/utils/dates/formatDate";
import { saveUrl } from "@/utils/download/saveUrl";
import { formatBytes } from "@/utils/formatBytes";

/** "v1.2.0"; an image built from a branch has a name instead */
const versionLabel = (version: string) => (/^\d/.test(version) ? `v${version}` : version);

interface BackupRowProps {
  backup: Backup;
  isDisabled: boolean;
  onRestore: () => void;
  onDelete: () => void;
}

/** One backup file: its kind, when it was made, how big it is and of which version, with a ⋯ to download, restore or delete it. */
export const BackupRow: FC<BackupRowProps> = ({ backup, isDisabled, onRestore, onDelete }) => {
  const { t } = useTranslation("admin");
  const kind = t(`backups.kind.${backup.kind}`);
  // Those of a schedule or an update come and go by themselves; the others stay until somebody deletes them
  const isAutomatic = backup.kind === "scheduled" || backup.kind === "auto";
  const details = [formatDateTime(backup.createdAt), formatBytes(backup.sizeBytes), backup.version && versionLabel(backup.version)].filter(Boolean).join(" · ");
  return (
    <div className="list-row py-3 ps-4 pe-2">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span className="row-title truncate">{kind}</span>
          {isAutomatic && (
            <Chip size="sm">
              {t("backups.autoBadge")}
            </Chip>
          )}
        </span>
        <span className="hint">{details}</span>
      </span>
      <MenuSheet
        label={t("backups.options", { kind, time: formatDateTime(backup.createdAt) })}
        title={kind}
        description={details}
        items={[
          // The browser streams it to disk; fetching it first would hold the whole database in memory
          { id: "download", title: t("backups.download"), icon: <Download />, onPress: () => saveUrl(backupDownloadUrl(backup.name), backup.name) },
          { id: "restore", title: t("backups.restore.action"), description: t("backups.restore.actionHint"), icon: <History />, isDisabled, onPress: onRestore },
          { id: "delete", title: t("backups.delete"), icon: <Trash2 />, isDanger: true, isDisabled, onPress: onDelete },
        ]}
      />
    </div>
  );
};
