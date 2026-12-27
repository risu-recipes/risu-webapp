import { useTranslation } from "react-i18next";
import { createBackup, deleteBackup, restoreBackup } from "@/api/backups";
import { isApiRequestError } from "@/api/client";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { useBackupSettings } from "./useBackupSettings";

const failureText = (error: unknown, fallback: string) => apiErrorMessage(error, fallback, { conflict: "admin:backups.errors.running" });

/** Connection or proxy timed out: the server may still go on with it */
const isUnanswered = (error: unknown) => isApiRequestError(error) && ((error.status === 0 && navigator.onLine) || [502, 503, 504].includes(error.status));

export function useBackups() {
  const { t } = useTranslation("admin");
  const creating = useToastAction(failureText);
  const restoring = useToastAction(failureText);
  const { isPending, run } = useToastAction(failureText);
  const { data, error, retry, reload, settings, isSaving, change } = useBackupSettings();

  /** It may have been deleted or rotated out meanwhile */
  const reloadWhenGone = (failure: unknown): never => {
    if (isApiRequestError(failure) && failure.status === 404) reload();
    throw failure;
  };

  return {
    backups: data?.backups,
    info: data && settings && { settings, timeZone: data.timeZone },
    error,
    retry,
    isCreating: creating.isPending,
    isRestoring: restoring.isPending,
    isSaving,
    isPending,
    create: async () => {
      if (await creating.run(createBackup, { success: t("backups.created"), failure: t("backups.errors.other") })) reload();
    },
    /** True if the server now restarts with it, as far as can be told */
    restore: (name: string) =>
      restoring.run(async () => {
        try {
          await restoreBackup(name);
        } catch (failure) {
          if (!isUnanswered(failure)) reloadWhenGone(failure);
        }
      }, { failure: t("backups.errors.restore") }),
    remove: async (name: string) => {
      if (await run(() => deleteBackup(name).catch(reloadWhenGone), { success: t("backups.deleted"), failure: t("backups.errors.delete") })) reload();
    },
    changeSettings: change,
  };
}
