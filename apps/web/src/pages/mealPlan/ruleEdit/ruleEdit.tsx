import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { FormLoading } from "@/components/loading/formLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { NotFound } from "@/components/states/notFound/notFound";
import { useAuth } from "@/contexts/authContext";
import { useCategoryList } from "@/hooks/useCategories";
import { useLabels } from "@/hooks/useLabels";
import { useRulesWithPlan } from "../rules/useRulesWithPlan";
import { emptyRuleForm, ruleToForm } from "../utils/ruleForm";
import { RuleEditForm } from "./ruleEditForm";

export const RuleEdit: FC = () => {
  const { t } = useTranslation("mealPlan");
  const { id } = useParams();
  const { rules, plan, isError, retry } = useRulesWithPlan();
  const { user } = useAuth();
  const { categories, isLoading: categoriesLoading } = useCategoryList();
  const { labels, isLoading: labelsLoading } = useLabels();
  const rule = id ? rules?.find((candidate) => candidate.id === id) : undefined;

  if (isError) return <ErrorState onRetry={retry} />;
  if (!rules || !plan || categoriesLoading || labelsLoading) {
    return (
      <SubPage pageFooter={false} title={t(id ? "rules.form.editTitle" : "rules.form.newTitle")} backTo="/meal-plan/rules">
        <FormLoading fields={4} isCard={false} />
      </SubPage>
    );
  }
  if (id && !rule) return <NotFound />;

  return <RuleEditForm key={rule?.id ?? "new"} ruleId={rule?.id} initial={rule ? ruleToForm(rule, { categoryIds: categories.map((category) => category.id), labelIds: labels.map((label) => label.id) }) : emptyRuleForm(plan.slots[0]?.id)} plan={plan} categories={categories} labels={labels} creator={rule && rule.createdBy !== user?.id ? { name: rule.createdByName } : undefined} />;
};
