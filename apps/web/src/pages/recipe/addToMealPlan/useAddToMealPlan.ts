import { isCalendarDate } from "@risu/shared/calendarDate";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { addEntry, getMealPlan } from "@/api/mealPlan";
import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";
import { localDay } from "@/utils/dates/localDay";

/** The day and slot to plan a recipe in, what the slot holds now (adding replaces it) and the call that adds it */
export function useAddToMealPlan(recipeId: string) {
  const { t } = useTranslation("recipe");
  const [date, setDate] = useState(() => localDay());
  const [pickedSlotId, setPickedSlotId] = useState<string | null>(null);
  const { isPending, run } = useToastAction();
  const isValid = isCalendarDate(date);
  const load = useCallback(() => (isValid ? getMealPlan(date, date) : Promise.resolve(null)), [date, isValid]);
  const { data, error, retry } = useAsync(load);

  const slots = useMemo(() => data?.plan.slots ?? [], [data]);
  const slotId = pickedSlotId && slots.some((slot) => slot.id === pickedSlotId) ? pickedSlotId : (slots[0]?.id ?? null);
  const occupant = data && isValid ? data.entries.find((entry) => entry.date === date && entry.slotId === slotId) : undefined;

  return {
    date,
    setDate,
    isValid,
    slots,
    slotId,
    setSlotId: setPickedSlotId,
    /** What the chosen slot holds now; the add replaces it */
    occupant,
    isShared: data?.plan.household != null,
    isLoading: isValid && !data && error === undefined,
    error,
    retry,
    isPending,
    /** Answers whether it worked */
    add: () =>
      slotId === null
        ? Promise.resolve(false)
        : run(() => addEntry({ date, slotId, recipeId }), { success: t("addToPlan.added"), failure: t("addToPlan.failed") }),
  };
}
