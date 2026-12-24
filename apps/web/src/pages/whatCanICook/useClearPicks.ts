import type { useFindParams } from "./useFindParams";
import type { FindParams } from "@/utils/whatCanICook/findParams";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { undoToast } from "@/utils/undoToast";
import { maxPicks } from "@/utils/whatCanICook/findParams";

/** Takes back every pick of the open tab, with a toast to undo it. What is picked since stays, as far as the limit allows */
export function useClearPicks(params: FindParams, { set, pick }: Pick<ReturnType<typeof useFindParams>, "set" | "pick">) {
  const { t } = useTranslation("find");
  const closeToastRef = useRef<() => void>(undefined);
  // On another page the undo would lead back here
  useEffect(() => () => closeToastRef.current?.(), []);

  return () => {
    const { start } = params;
    const before = params[start];
    set({ [start]: [] });
    closeToastRef.current = undoToast(t("menu.cleared"), () => void pick(start, (since) => [...new Set([...before, ...since])].slice(0, maxPicks[start])));
  };
}
