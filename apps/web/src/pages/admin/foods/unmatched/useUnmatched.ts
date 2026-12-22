import type { UnmatchedFoodName, UnmatchedFoodNames } from "@risu/shared/foods/foodApi";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { addFoodSpelling, getUnmatchedFoodNames, ignoreFoodName, unignoreFoodName } from "../../../../api/foods";
import { useAsync } from "../../../../hooks/useAsync";
import { useToastAction } from "../../../../hooks/useToastAction";

/**
 * The names that match no food and what the admin does with them: make one a spelling of a food, ignore it, or
 * bring an ignored one back. The list changes in place once the server agreed; bringing one back loads it again,
 * as only the server knows its recipe count.
 */
export function useUnmatched() {
  const { t } = useTranslation("foods");
  // A new refresh key loads again while the list stays on screen
  const [refreshKey, setRefreshKey] = useState(0);
  const { data, error, retry } = useAsync(getUnmatchedFoodNames, refreshKey);
  const [changed, setChanged] = useState<{ source: UnmatchedFoodNames; value: UnmatchedFoodNames }>();
  const list = changed?.source === data ? changed?.value : data;
  const { isPending, run } = useToastAction();

  const change = (next: (current: UnmatchedFoodNames) => UnmatchedFoodNames) => {
    if (data && list) setChanged({ source: data, value: next(list) });
  };
  const without = (name: string) => (current: UnmatchedFoodNames) => ({ ...current, items: current.items.filter((item) => item.name !== name) });

  return {
    list,
    error,
    retry,
    isPending,
    addSpelling: async (item: UnmatchedFoodName, food: { id: string; name: string }) => {
      const done = await run(() => addFoodSpelling(food.id, item.language, item.name), {
        success: t("unmatched.toast.spellingAdded", { name: item.name, food: food.name }),
        failure: t("unmatched.toast.spellingFailed"),
      });
      if (done) change(without(item.name));
      return done;
    },
    ignore: async (item: UnmatchedFoodName) => {
      const done = await run(() => ignoreFoodName(item.name), { success: t("unmatched.toast.ignored", { name: item.name }), failure: t("unmatched.toast.ignoreFailed") });
      if (done) change((current) => ({ ...without(item.name)(current), ignored: [...current.ignored, item.name] }));
    },
    unignore: async (name: string) => {
      const done = await run(() => unignoreFoodName(name), { success: t("unmatched.toast.unignored", { name }), failure: t("unmatched.toast.unignoreFailed") });
      if (done) {
        change((current) => ({ ...current, ignored: current.ignored.filter((other) => other !== name) }));
        setRefreshKey((key) => key + 1);
      }
    },
  };
}
