import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { DatabaseBackup } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DeleteDialog } from "@/components/dialogs/deleteDialog/deleteDialog";
import { Section } from "@/components/layouts/section/section";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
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

      <Section label={t("backups.list")}>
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
      </Section>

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
