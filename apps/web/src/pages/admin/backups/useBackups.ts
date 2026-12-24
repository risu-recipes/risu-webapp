import { useTranslation } from "react-i18next";
import { createBackup, deleteBackup, listBackups } from "@/api/backups";
import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";
import { createBackupFailure } from "./utils/backupErrors";

/** The backups of the instance: the list, making one (with its busy state and the 409/429 messages), download and delete. */
export function useBackups() {
  const { t } = useTranslation("admin");
  const creating = useToastAction((error) => t(`backups.errors.${createBackupFailure(error)}`));
  const { isPending, run } = useToastAction();
  const { data, error, retry, reload } = useAsync(listBackups);

  return {
    backups: data?.backups,
    settings: data?.settings,
    error,
    retry,
    isCreating: creating.isPending,
    isPending,
    create: async () => {
      if (await creating.run(createBackup, { success: t("backups.created"), failure: t("backups.errors.other") })) reload();
    },
    remove: async (name: string) => {
      if (await run(() => deleteBackup(name), { success: t("backups.deleted"), failure: t("backups.errors.delete") })) reload();
    },
  };
}
