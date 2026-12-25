import type { BackupSettings } from "@risu/shared/backup";
import { toast } from "@heroui/react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { listBackups, updateBackupSettings } from "@/api/backups";
import { useAsync } from "@/hooks/useAsync";
import { apiErrorMessage } from "@/utils/apiErrorMessage";

/** Changes that go to the server together */
interface Batch {
  patch: Partial<BackupSettings>;
  /** Whether they were saved */
  result: Promise<boolean>;
}

/**
 * The list of backups with the settings of the automatic ones, which are saved with each change. A change shows at once.
 * One made while another is being saved waits and is sent after it, together with the others that wait, so none is lost
 * and no control has to be disabled meanwhile (a disabled one loses the focus).
 */
export function useBackupSettings() {
  const { t } = useTranslation("admin");
  /** How many changes were saved so far: a list asked for before the last one may not have it yet */
  const savesRef = useRef(0);
  const load = useCallback(async () => {
    const saves = savesRef.current;
    return { ...(await listBackups()), saves };
  }, []);
  const { data, error, retry, reload } = useAsync(load);

  // The server's answer to the last change, until a list asked for after it is in
  const [saved, setSaved] = useState<{ settings: BackupSettings; saves: number }>();
  const [draft, setDraft] = useState<Partial<BackupSettings>>({});
  const waitingRef = useRef<Batch | null>(null);
  const sendingRef = useRef<Promise<boolean> | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isSavedNewer = data !== undefined && saved !== undefined && saved.saves > data.saves;

  const send = async (patch: Partial<BackupSettings>): Promise<boolean> => {
    try {
      const { settings } = await updateBackupSettings(patch);
      savesRef.current += 1;
      setSaved({ settings, saves: savesRef.current });
      return true;
    } catch (failure) {
      console.error(failure);
      toast.danger(apiErrorMessage(failure, t("backups.errors.settings")));
      return false;
    } finally {
      const waiting = waitingRef.current;
      waitingRef.current = null;
      sendingRef.current = waiting && waiting.result;
      setDraft(waiting?.patch ?? {});
      setIsSaving(waiting !== null);
    }
  };

  return {
    data,
    error,
    retry,
    reload,
    settings: data && { ...(isSavedNewer ? saved.settings : data.settings), ...draft },
    isSaving,
    /** Answers whether it was saved */
    change: (patch: Partial<BackupSettings>): Promise<boolean> => {
      setDraft((current) => ({ ...current, ...patch }));
      setIsSaving(true);
      if (waitingRef.current) {
        Object.assign(waitingRef.current.patch, patch);
        return waitingRef.current.result;
      }
      const batch = { ...patch };
      if (sendingRef.current) {
        // Also after one that failed: it says nothing about this one
        const result = sendingRef.current.then(() => send(batch));
        waitingRef.current = { patch: batch, result };
        return result;
      }
      sendingRef.current = send(batch);
      return sendingRef.current;
    },
  };
}
