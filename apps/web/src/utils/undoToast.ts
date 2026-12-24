import { toast } from "@heroui/react";
import { Undo2 } from "lucide-react";
import { i18n } from "../i18n/i18n";
import { toastAction } from "./toastAction";

const undoTimeout = 6000;

/** Tells what was just done, with an Undo button that takes it back. Answers how to close it, for a page that is left */
export function undoToast(message: string, onUndo: () => void, show: typeof toast | typeof toast.success = toast): () => void {
  const id = show(message, {
    timeout: undoTimeout,
    actionProps: toastAction(Undo2, i18n.t("common:undo"), () => {
      toast.close(id);
      onUndo();
    }),
  });
  return () => toast.close(id);
}
