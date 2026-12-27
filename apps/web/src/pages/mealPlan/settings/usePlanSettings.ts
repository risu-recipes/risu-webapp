import type { SlotsInput } from "../utils/slotList";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { saveFillDays, saveSlots, saveUseUpIngredients } from "@/api/mealPlan";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";

const isPlanChanged = (error: unknown) => isApiRequestError(error) && error.code === "plan_changed";

/**
 * `version` is the plan version on screen: if the plan changed since, the server refuses to remove slots and the
 * plan reloads
 */
export function usePlanSettings(reload: () => void, version?: number) {
  const { t } = useTranslation("mealPlan");
  const { isPending, run } = useToastAction((error, fallback) => {
    if (!isPlanChanged(error)) return apiErrorMessage(error, fallback);
    reload();
    return t("settings.toast.planChanged");
  });

  const change = async (action: () => Promise<unknown>, success?: string) => {
    const done = await run(action, { success, failure: t("settings.toast.saveFailed") });
    if (done) reload();
    return done;
  };

  return {
    isPending,
    /** Answers whether it worked */
    changeSlots: (slots: SlotsInput, success?: string) => change(() => saveSlots(slots, version), success),
    changeFillDays: (days: number) => change(() => saveFillDays(days)),
    changeUseUp: (useUp: boolean) => change(() => saveUseUpIngredients(useUp)),
  };
}
