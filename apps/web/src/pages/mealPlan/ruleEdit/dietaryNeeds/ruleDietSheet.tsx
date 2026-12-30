import type { FC } from "react";
import type { PersonNeeds } from "./useNeedsInPlan";
import type { RuleNeeds } from "@/pages/mealPlan/utils/ruleForm";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { DietChoice } from "@/components/fields/dietChoice/dietChoice";
import { dietInText } from "@/utils/foods/contentText";
import { AlreadyApplied } from "./alreadyApplied";

export interface RuleNeedsSheetProps {
  rule: RuleNeeds;
  onChange: (patch: Partial<RuleNeeds>) => void;
  /** Whose needs count anyway; empty when the rule ignores them */
  people: PersonNeeds[];
  /** Given when their needs could not be loaded */
  onRetry?: () => void;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export const RuleDietSheet: FC<RuleNeedsSheetProps> = ({ rule, onChange, people, onRetry, isOpen, onOpenChange }) => {
  const { t } = useTranslation(["mealPlan", "common"]);
  const applied = people.flatMap(({ userId, name, diet }) => (diet ? [{ id: userId, source: t("rules.form.forPerson", { name }), text: dietInText(diet) }] : []));
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("rules.form.diet")}>
      <ResponsiveDialog.Body className="flex flex-col gap-5">
        <DietChoice label={t("rules.form.diet")} noneLabel={t("rules.form.noDiet")} value={rule.diet} onChange={(diet) => onChange({ diet })} />
        <AlreadyApplied onRetry={onRetry} lines={applied} />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button fullWidth variant="primary" onPress={() => onOpenChange(false)}>
          {t("common:actions.done")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
