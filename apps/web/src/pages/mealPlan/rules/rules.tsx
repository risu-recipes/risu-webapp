import type { FC } from "react";
import { Button, buttonVariants } from "@heroui/react";
import { maxRules } from "@risu/shared/mealPlan";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ErrorState } from "../../../components/errorState/errorState";
import { CardsLoading } from "../../../components/loading/cardsLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useAuth } from "../../../contexts/authContext";
import { useCategories } from "../../../hooks/useCategories";
import { useLabels } from "../../../hooks/useLabels";
import { usePlanInfo } from "../usePlanInfo";
import { RuleCard } from "./ruleCard";
import { useRules } from "./useRules";

/** `/meal-plan/rules`: the rules that fill the plan, with how many recipes each one matches. */
export const Rules: FC = () => {
  const { t } = useTranslation("mealPlan");
  const { rules, error, retry } = useRules();
  const { plan } = usePlanInfo();
  const categories = useCategories();
  const { labels } = useLabels();
  const { user } = useAuth();

  if (error !== undefined && !rules) return <ErrorState onRetry={retry} />;

  const context = { categories, labels, householdName: plan?.household?.name ?? null, viewerId: user?.id };
  const isFull = (rules?.length ?? 0) >= maxRules;
  const footer = (
    <div className="action-footer">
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
    </div>
  );

  return (
    <SubPage title={t("rules.title")} backTo="/meal-plan" footer={footer}>
      <p className="hint px-1">{t("rules.hint")}</p>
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
