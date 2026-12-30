import type { FC } from "react";
import type { RuleNeeds } from "@/pages/mealPlan/utils/ruleForm";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SheetField } from "@/components/fields/sheetField/sheetField";
import { contentsLine, dietName } from "@/utils/foods/contentText";
import { RuleContentsSheet } from "./ruleContentsSheet";
import { RuleDietSheet } from "./ruleDietSheet";
import { useNeedsInPlan } from "./useNeedsInPlan";

interface DietaryNeedsFilterProps {
  rule: RuleNeeds;
  isShared: boolean;
  onChange: (patch: Partial<RuleNeeds>) => void;
}

/** Two fields whose sheets say what counts already */
export const DietaryNeedsFilter: FC<DietaryNeedsFilterProps> = ({ rule, isShared, onChange }) => {
  const { t } = useTranslation("mealPlan");
  const [open, setOpen] = useState<"diet" | "contents" | null>(null);
  const { people, hasFailed, retry } = useNeedsInPlan(isShared);
  const isIgnored = rule.ignoreDietaryNeeds;
  const sheetProps = { rule, onChange, people: isIgnored ? [] : people, onRetry: hasFailed && !isIgnored ? retry : undefined, onOpenChange: (isOpen: boolean) => !isOpen && setOpen(null) };
  const applied = t(isShared ? "rules.form.householdApplied" : "rules.form.yoursApplied");

  return (
    <>
      <SheetField
        label={t("rules.form.diet")}
        value={rule.diet ? dietName(rule.diet) : undefined}
        placeholder={isIgnored ? t("rules.form.noDiet") : applied}
        onPress={() => setOpen("diet")}
      />
      <SheetField
        label={t("rules.form.avoids")}
        value={contentsLine(rule.avoids) || undefined}
        placeholder={isIgnored ? t("rules.form.needsIgnored") : applied}
        onPress={() => setOpen("contents")}
      />
      <RuleDietSheet {...sheetProps} isOpen={open === "diet"} />
      <RuleContentsSheet {...sheetProps} isOpen={open === "contents"} />
    </>
  );
};
