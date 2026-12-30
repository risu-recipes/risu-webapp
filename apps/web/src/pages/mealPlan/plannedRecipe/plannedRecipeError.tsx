import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { SearchX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { isApiRequestError } from "@/api/client";
import { ErrorState } from "@/components/states/errorState/errorState";
import { PageState } from "@/components/states/pageState/pageState";

/** The copy goes with the last meal that uses it, and belongs to one plan */
export const PlannedRecipeError: FC<{ error: unknown; onRetry: () => void }> = ({ error, onRetry }) => {
  const { t } = useTranslation("mealPlan");
  if (!isApiRequestError(error) || error.status !== 404) return <ErrorState onRetry={onRetry} />;
  return (
    <PageState icon={SearchX} title={t("planned.goneTitle")} actions={<Link to="/meal-plan" className={buttonVariants({ variant: "primary" })}>{t("planned.toPlan")}</Link>}>
      {t("planned.goneText")}
    </PageState>
  );
};
