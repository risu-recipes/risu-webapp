import type { FC } from "react";
import type { RuleNeedsSheetProps } from "./ruleDietSheet";
import { Button } from "@heroui/react";
import { contentsLeftOutBy } from "@risu/shared/foods/contents";
import { contentsLeftOut } from "@risu/shared/foods/dietaryNeeds";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { ContentChips } from "@/components/fields/contentChips/contentChips";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";
import { contentsInText, dietName } from "@/utils/foods/contentText";
import { AlreadyApplied } from "./alreadyApplied";

/** Offers only what is not left out already */
export const RuleContentsSheet: FC<RuleNeedsSheetProps> = ({ rule, onChange, people, onRetry, isOpen, onOpenChange }) => {
  const { t } = useTranslation(["mealPlan", "common"]);
  const applied = [
    ...people.map((person) => ({ id: person.userId, source: t("rules.form.forPerson", { name: person.name }), contents: contentsLeftOut([person]) })),
    ...(rule.diet ? [{ id: "diet", source: t("rules.form.byDiet", { diet: dietName(rule.diet) }), contents: contentsLeftOutBy(rule.diet) }] : []),
  ].filter(({ contents }) => contents.length > 0);

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("rules.form.avoids")}>
      <ResponsiveDialog.Body className="flex flex-col gap-5">
        <ContentChips value={rule.avoids} hidden={applied.flatMap(({ contents }) => contents)} onChange={(avoids) => onChange({ avoids })} />
        <AlreadyApplied onRetry={onRetry} lines={applied.map(({ id, source, contents }) => ({ id, source, text: contentsInText(contents) }))} />
        <SwitchRow
          label={t("rules.form.ignoreNeeds")}
          description={t(rule.ignoreDietaryNeeds ? "rules.form.ignoresNeedsHint" : "rules.form.ignoreNeedsHint")}
          isSelected={rule.ignoreDietaryNeeds}
          onChange={(ignoreDietaryNeeds) => onChange({ ignoreDietaryNeeds })}
        />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button fullWidth variant="primary" onPress={() => onOpenChange(false)}>
          {t("common:actions.done")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
