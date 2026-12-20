import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { DatabaseBackup } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DeleteDialog } from "../../../components/deleteDialog/deleteDialog";
import { ErrorState } from "../../../components/errorState/errorState";
import { RowsLoading } from "../../../components/loading/rowsLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { AutoBackupSettings } from "./autoBackupSettings";
import { BackupRow } from "./backupRow";
import { useBackups } from "./useBackups";

/** `/admin/backups`: make a backup of the database, download or delete the copies. */
export const Backups: FC = () => {
  const { t } = useTranslation("admin");
  const { backups, settings, error, retry, isCreating, isPending, create, remove } = useBackups();
  const [toDelete, setToDelete] = useState<string | null>(null);

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("backups.title")} backTo="/admin">
      <Button variant="primary" fullWidth isPending={isCreating} isDisabled={isPending} onPress={() => void create()}>
        <DatabaseBackup />
        {t("backups.create")}
      </Button>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("backups.list")}</p>
        {!backups ? (
          <RowsLoading trailing="icon-buttons" />
        ) : backups.length === 0 ? (
          <p className="hint px-1">{t("backups.empty")}</p>
        ) : (
          <Card className="list-card">
            {backups.map((backup) => (
              <BackupRow key={backup.name} backup={backup} isDisabled={isPending || isCreating} onDelete={() => setToDelete(backup.name)} />
            ))}
          </Card>
        )}
      </section>

      {settings && <AutoBackupSettings settings={settings} />}

      <p className="hint px-1">{t("backups.note")}</p>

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
