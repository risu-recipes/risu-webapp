import type { PlanView } from "@risu/shared/user";
import { useState } from "react";
import { usePreferences } from "@/hooks/usePreferences";

/** The list of days ("week") or the month, as the account last had it. A change shows at once and is saved with the account. */
export function usePlanView(): [PlanView, (view: PlanView) => void] {
  const { user, save } = usePreferences();
  const [chosen, setChosen] = useState<PlanView>();
  const change = (view: PlanView) => {
    setChosen(view);
    void save({ planView: view });
  };
  return [chosen ?? user?.planView ?? "week", change];
}
