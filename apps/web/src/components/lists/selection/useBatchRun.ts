import { toast } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { undoToast } from "@/utils/undoToast";

export type Undo = () => Promise<unknown>;

/** Each action is all or nothing; reload also after a failure, which may mean an item is gone */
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

  /** action returns how to undo it, if possible */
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
