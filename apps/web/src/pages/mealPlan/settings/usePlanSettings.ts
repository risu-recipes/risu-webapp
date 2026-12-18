import type { SlotsInput } from "../utils/slotList";
import { useTranslation } from "react-i18next";
import { saveFillDays, saveSlots } from "../../../api/mealPlan";
import { useToastAction } from "../../../hooks/useToastAction";

/** Changes to the plan's slots and fill days; each tells the outcome and asks for the plan to load again when it worked */
export function usePlanSettings(reload: () => void) {
  const { t } = useTranslation("mealPlan");
  const { isPending, run } = useToastAction();

  const change = async (action: () => Promise<unknown>, success?: string) => {
    const done = await run(action, { success, failure: t("settings.toast.saveFailed") });
    if (done) reload();
    return done;
  };

  return {
    isPending,
    /** Answers whether it worked */
    changeSlots: (slots: SlotsInput, success?: string) => change(() => saveSlots(slots), success),
    changeFillDays: (days: number) => change(() => saveFillDays(days)),
  };
}
