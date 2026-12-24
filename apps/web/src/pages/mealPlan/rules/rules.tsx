import type { FC } from "react";
import { Button, buttonVariants } from "@heroui/react";
import { maxRules } from "@risu/shared/mealPlan";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { CardsLoading } from "@/components/loading/cardsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAuth } from "@/contexts/authContext";
import { useCategories } from "@/hooks/useCategories";
import { useLabels } from "@/hooks/useLabels";
import { RuleCard } from "./ruleCard";
import { useRulesWithPlan } from "./useRulesWithPlan";

/** `/meal-plan/rules`: the rules that fill the plan, with how many recipes each one matches. */
export const Rules: FC = () => {
  const { t } = useTranslation("mealPlan");
  const { rules, plan, isError, retry } = useRulesWithPlan();
  const categories = useCategories();
  const { labels } = useLabels();
  const { user } = useAuth();

  if (isError) return <ErrorState onRetry={retry} />;

  const context = { categories, labels, householdName: plan?.household?.name ?? null, viewerId: user?.id };
  const isFull = (rules?.length ?? 0) >= maxRules;
  const footer = (
    <ActionFooter>
      {isFull ? (
        <Button variant="primary" fullWidth isDisabled>
          <Plus />
          {t("rules.new")}
        </Button>
      ) : (
        <Link to="/meal-plan/rules/new" className={buttonVariants({ variant: "primary", fullWidth: true })}>
          <Plus />
          {t("rules.new")}
        </Link>
      )}
    </ActionFooter>
  );

  return (
    <SubPage pageFooter={false} title={t("rules.title")} backTo="/meal-plan" intro={t("rules.hint")} footer={footer}>
      {isFull && <p className="hint px-1">{t("rules.limitReached", { max: maxRules })}</p>}
      {!rules || !plan ? (
        <CardsLoading variant="rule" />
      ) : rules.length === 0 ? (
        <p className="hint px-1">{t("rules.empty")}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {rules.map((rule) => (
            <RuleCard key={rule.id} rule={rule} slots={plan.slots} context={context} />
          ))}
        </div>
      )}
    </SubPage>
  );
};
