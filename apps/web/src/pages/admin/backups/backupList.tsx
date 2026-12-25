import type { Backup } from "@risu/shared/backup";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BackupRow } from "./backupRow";

/** With more, the settings below would be far down: hundreds of backups can be kept */
const COLLAPSED_COUNT = 10;

interface BackupListProps {
  backups: Backup[];
  isDisabled: boolean;
  onRestore: (backup: Backup) => void;
  onDelete: (backup: Backup) => void;
}

/** The backups, newest first; the older ones of a long list only when asked for. */
export const BackupList: FC<BackupListProps> = ({ backups, isDisabled, onRestore, onDelete }) => {
  const { t } = useTranslation("admin");
  const [showAll, setShowAll] = useState(false);
  if (backups.length === 0) return <p className="hint px-1">{t("backups.empty")}</p>;
  const shown = showAll ? backups : backups.slice(0, COLLAPSED_COUNT);
  return (
    <>
      <Card className="list-card">
        {shown.map((backup) => (
          <BackupRow key={backup.name} backup={backup} isDisabled={isDisabled} onRestore={() => onRestore(backup)} onDelete={() => onDelete(backup)} />
        ))}
      </Card>
      {shown.length < backups.length && (
        <Button variant="secondary" fullWidth onPress={() => setShowAll(true)}>
          {t("backups.showAll", { count: backups.length })}
        </Button>
      )}
    </>
  );
};
