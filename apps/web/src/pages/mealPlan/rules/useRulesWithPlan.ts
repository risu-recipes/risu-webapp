import { usePlanInfo } from "../usePlanInfo";
import { useRules } from "./useRules";

/** The rules and the plan they fill, for the pages that need both: one failure is a failure of the page. */
export function useRulesWithPlan() {
  const { rules, error: rulesError, retry: retryRules } = useRules();
  const { plan, error: planError, retry: retryPlan } = usePlanInfo();
  return {
    rules,
    plan,
    isError: (!rules && rulesError !== undefined) || (!plan && planError !== undefined),
    retry: () => {
      retryRules();
      retryPlan();
    },
  };
}
