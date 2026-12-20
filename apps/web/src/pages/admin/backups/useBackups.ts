import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { createBackup, deleteBackup, listBackups } from "../../../api/backups";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";
import { createBackupFailure } from "../../../utils/admin/backupErrors";

/** The backups of the instance: the list, making one (with its busy state and the 409/429 messages), download and delete. */
export function useBackups() {
  const { t } = useTranslation("admin");
  const [version, setVersion] = useState(0);
  const [isCreating, setIsCreating] = useState(false);
  const { isPending, run } = useToastAction();
  const { data, error, retry } = useAsync(listBackups, version);
  const reload = () => setVersion((count) => count + 1);

  const create = async () => {
    setIsCreating(true);
    try {
      await createBackup();
      toast.success(t("backups.created"));
      reload();
    } catch (failure) {
      console.error(failure);
      toast.danger(t(`backups.errors.${createBackupFailure(failure)}`));
    } finally {
      setIsCreating(false);
    }
  };

  return {
    backups: data?.backups,
    settings: data?.settings,
    error,
    retry,
    isCreating,
    isPending,
    create,
    remove: async (name: string) => {
      if (await run(() => deleteBackup(name), { success: t("backups.deleted"), failure: t("backups.errors.delete") })) reload();
    },
  };
}
