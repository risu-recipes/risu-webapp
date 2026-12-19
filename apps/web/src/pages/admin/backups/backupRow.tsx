import type { Backup } from "@risu/shared/backup";
import type { FC } from "react";
import { Button, buttonVariants, Chip } from "@heroui/react";
import { Download, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { backupDownloadUrl } from "../../../api/backups";
import { formatBytes } from "../../../utils/admin/formatBytes";
import { formatDateTime } from "../../../utils/admin/formatDate";

interface BackupRowProps {
  backup: Backup;
  isDisabled: boolean;
  onDelete: () => void;
}

/** One backup file: its kind, when it was made and how big it is, with download and delete. */
export const BackupRow: FC<BackupRowProps> = ({ backup, isDisabled, onDelete }) => {
  const { t } = useTranslation("admin");
  return (
    <div className="list-row px-4 py-3">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span className="row-title truncate">{t(`backups.kind.${backup.kind}`)}</span>
          {backup.kind !== "manual" && (
            <Chip size="sm" variant="soft">
              {t("backups.autoBadge")}
            </Chip>
          )}
        </span>
        <span className="hint">
          {formatDateTime(backup.createdAt)} · {formatBytes(backup.sizeBytes)}
        </span>
      </span>
      <a href={backupDownloadUrl(backup.name)} download={backup.name} className={buttonVariants({ isIconOnly: true, size: "sm", variant: "secondary" })} aria-label={t("backups.download")}>
        <Download />
      </a>
      <Button isIconOnly size="sm" variant="danger-soft" aria-label={t("backups.delete")} isDisabled={isDisabled} onPress={onDelete}>
        <Trash2 />
      </Button>
    </div>
  );
};
