import type { MealPlanRule, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { RuleContext } from "../utils/ruleSummary";
import { Card, Chip } from "@heroui/react";
import { ChevronRight, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { filterChips, ruleProblem, slotsText, weekdaysText } from "../utils/ruleSummary";

interface RuleCardProps {
  rule: MealPlanRule;
  slots: MealPlanSlot[];
  context: RuleContext;
}

/** A rule in the list: its name, when it applies, its filters, how many recipes match and what is wrong with it. */
export const RuleCard: FC<RuleCardProps> = ({ rule, slots, context }) => {
  const { t } = useTranslation("mealPlan");
  const problem = ruleProblem(rule, context.labels);
  const chips = filterChips(rule, context);
  return (
    <Link to={`/meal-plan/rules/${rule.id}`} className="block" aria-label={t("rules.edit", { name: rule.name })}>
      <Card className="rule-card" data-broken={problem !== null}>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="row-title truncate">{rule.name}</h2>
            <p className="hint">{[weekdaysText(rule.weekdays), slotsText(rule.slotIds, slots)].filter(Boolean).join(" · ")}</p>
          </div>
          <ChevronRight className="list-chevron" aria-hidden />
        </div>
        {chips.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {chips.map((chip) => (
              <Chip key={chip.id} size="sm" variant="soft">
                {chip.text}
              </Chip>
            ))}
          </div>
        )}
        {problem && (
          <p className="text-danger flex items-center gap-1.5 text-sm font-semibold">
            <TriangleAlert className="size-4" aria-hidden />
            {t(`rules.problem.${problem}`)}
          </p>
        )}
        <p className={problem ? "text-danger text-sm" : "hint"}>{t("rules.matches", { count: rule.matchCount })}</p>
      </Card>
    </Link>
  );
};
