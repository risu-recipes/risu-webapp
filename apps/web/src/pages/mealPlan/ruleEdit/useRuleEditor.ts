import type { RuleForm } from "../utils/ruleForm";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { createRule, deleteRule, replaceRule } from "@/api/mealPlan";
import { useToastAction } from "@/hooks/useToastAction";
import { toRuleInput } from "../utils/ruleForm";

/** Saving and deleting a rule (`ruleId` unset for a new one); both lead back to the list when they worked, after `beforeLeaving` */
export function useRuleEditor(ruleId: string | undefined, beforeLeaving: () => void) {
  const { t } = useTranslation("mealPlan");
  const navigate = useNavigate();
  const { isPending, run } = useToastAction();

  const finish = async (action: () => Promise<unknown>, messages: { success: string; failure: string }) => {
    if (!(await run(action, messages))) return;
    beforeLeaving();
    void navigate("/meal-plan/rules", { replace: true });
  };

  return {
    isPending,
    save: (form: RuleForm) =>
      finish(() => (ruleId ? replaceRule(ruleId, toRuleInput(form)) : createRule(toRuleInput(form))), {
        success: t(ruleId ? "rules.toast.saved" : "rules.toast.created"),
        failure: t("rules.toast.saveFailed"),
      }),
    remove: () => finish(() => deleteRule(ruleId ?? ""), { success: t("rules.toast.deleted"), failure: t("rules.toast.deleteFailed") }),
  };
}
