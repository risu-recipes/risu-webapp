import { usePlanInfo } from "../usePlanInfo";
import { useRules } from "./useRules";

/** The page needs both, so if one fails to load the page shows the error */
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
