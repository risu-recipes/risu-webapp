import type { Backup } from "@risu/shared/backup";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { DatabaseBackup } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DeleteDialog } from "@/components/dialogs/deleteDialog/deleteDialog";
import { Section } from "@/components/layouts/section/section";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { AutoBackupSettings } from "./autoBackupSettings";
import { BackupList } from "./backupList";
import { RestoreDialog } from "./restoreDialog";
import { Restoring } from "./restoring";
import { useBackups } from "./useBackups";

/** `/admin/backups`: make a backup of the database, download, restore or delete the copies, and set up the automatic ones. */
export const Backups: FC = () => {
  const { t } = useTranslation("admin");
  const { backups, info, error, retry, isCreating, isRestoring, isSaving, isPending, create, restore, remove, changeSettings } = useBackups();
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [toRestore, setToRestore] = useState<Backup | null>(null);
  const [isRestoreOpen, setIsRestoreOpen] = useState(false);
  const [restored, setRestored] = useState<Backup | null>(null);

  if (restored) return <Restoring createdAt={restored.createdAt} />;
  if (error) return <ErrorState onRetry={retry} />;

  const isBusy = isPending || isCreating || isRestoring;
  const askToRestore = (backup: Backup) => {
    setToRestore(backup);
    setIsRestoreOpen(true);
  };
  const startRestoring = async (backup: Backup) => {
    if (await restore(backup.name)) setRestored(backup);
    else setIsRestoreOpen(false);
  };

  return (
    <SubPage title={t("backups.title")} backTo="/admin">
      <Button variant="primary" fullWidth isPending={isCreating} isDisabled={isPending || isRestoring} onPress={() => void create()}>
        <DatabaseBackup />
        {t("backups.create")}
      </Button>

      <Section label={t("backups.list")}>
        {backups ? (
          <BackupList backups={backups} isDisabled={isBusy} onRestore={askToRestore} onDelete={(backup) => setToDelete(backup.name)} />
        ) : (
          <RowsLoading trailing="icon-button" />
        )}
        <p className="hint px-1">{t("backups.note")}</p>
      </Section>

      {info && <AutoBackupSettings info={info} isSaving={isSaving} onChange={changeSettings} />}

      <RestoreDialog isOpen={isRestoreOpen} backup={toRestore} isPending={isRestoring} onClose={() => setIsRestoreOpen(false)} onRestore={(backup) => void startRestoring(backup)} />
      <DeleteDialog
        isOpen={toDelete !== null}
        onClose={() => setToDelete(null)}
        onDelete={() => (toDelete ? remove(toDelete) : undefined)}
        title={t("backups.deleteTitle")}
        description={t("backups.deleteText")}
      />
    </SubPage>
  );
};
