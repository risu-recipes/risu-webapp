import type { useFindParams } from "./useFindParams";
import { toast } from "@heroui/react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { maxPicks } from "@/utils/whatCanICook/findParams";

type Pick = ReturnType<typeof useFindParams>["pick"];

/**
 * Changes the picks of a tab. Ids `isGone` knows (nothing the person sees picked) leave the address on the way, so they
 * do not use up the limit, and a pick over the limit says so instead of doing nothing.
 */
export function usePicking(pick: Pick, isGone: Record<Parameters<Pick>[0], (id: string) => boolean>) {
  const { t } = useTranslation("find");
  const toastRef = useRef<string>(undefined);
  return (...[key, change]: Parameters<Pick>) => {
    if (pick(key, (picks) => change(picks.filter((id) => !isGone[key](id))))) return;
    // One at a time, however often someone taps
    if (toastRef.current) toast.close(toastRef.current);
    toastRef.current = toast(t(`limit.${key}`, { max: maxPicks[key] }));
  };
}
