import type { Backup } from "@risu/shared/backup";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";
import { formatDateTime } from "@/utils/dates/formatDate";

interface RestoreDialogProps {
  isOpen: boolean;
  /** Stays while the dialog closes; null before the first one */
  backup: Backup | null;
  isPending: boolean;
  onClose: () => void;
  onRestore: (backup: Backup) => void;
}

const EFFECTS = ["data", "pictures", "restart", "wayBack"] as const;

/** Says what restoring a backup does to everyone, and wants the word typed before it does. */
export const RestoreDialog: FC<RestoreDialogProps> = ({ isOpen, backup, isPending, onClose, onRestore }) => {
  const { t } = useTranslation("admin");
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      title={t("backups.restore.title")}
      typedName={t("backups.restore.word")}
      confirmLabel={t("backups.restore.action")}
      isPending={isPending}
      staysWhilePending
      onConfirm={() => {
        if (backup) onRestore(backup);
      }}
    >
      <p>{t("backups.restore.intro", { time: backup ? formatDateTime(backup.createdAt) : "" })}</p>
      <ul className="hint flex list-disc flex-col gap-1.5 ps-5">
        {EFFECTS.map((effect) => (
          <li key={effect}>{t(`backups.restore.effects.${effect}`)}</li>
        ))}
      </ul>
    </ConfirmDialog>
  );
};
