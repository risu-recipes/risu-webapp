import { toast } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { undoToast } from "@/utils/undoToast";

export type Undo = () => Promise<unknown>;

/**
 * Runs what is done with the selected items. Each action saves everything or nothing; once it is done `onDone` ends the
 * selection, and a toast says what was done and takes it back. `reload` brings the list up to date, also after a failure,
 * which can mean that an item is gone.
 */
export function useBatchRun(onDone: () => void, reload: () => void) {
  const { t } = useTranslation("selection");
  const { isPending, run } = useToastAction();

  const takeBack = async (undo: Undo) => {
    try {
      await undo();
    } catch (error) {
      console.error(error);
      toast.danger(apiErrorMessage(error, t("undoFailed")));
    }
    reload();
  };

  const finish = (doneText: string, undo?: Undo) => {
    onDone();
    if (undo) undoToast(doneText, () => void takeBack(undo));
    else toast(doneText);
  };

  /** Runs the action, which answers how to undo it if there is something to undo */
  const act = async (doneText: string, action: () => Promise<Undo | undefined>): Promise<boolean> => {
    let undo: Undo | undefined;
    const isDone = await run(async () => {
      undo = await action();
    }, { failure: t("failed") });
    reload();
    if (isDone) finish(doneText, undo);
    return isDone;
  };

  return { isPending, act, finish };
}
