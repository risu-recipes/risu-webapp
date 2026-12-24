import type { FC } from "react";
import { Button, buttonVariants } from "@heroui/react";
import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageState } from "../pageState/pageState";

interface ErrorStateProps {
  onRetry: () => void;
}

/** Shown when loading failed; offers to try again. */
export const ErrorState: FC<ErrorStateProps> = ({ onRetry }) => {
  const { t } = useTranslation();
  return (
    <PageState
      icon={TriangleAlert}
      title={t("errorState.title")}
      actions={(
        <>
          <Button variant="primary" onPress={onRetry}>
            {t("actions.tryAgain")}
          </Button>
          <Link to="/" className={buttonVariants({ variant: "secondary" })}>
            {t("actions.backToRecipes")}
          </Link>
        </>
      )}
    >
      {t("errorState.description")}
    </PageState>
  );
};
