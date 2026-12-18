import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { SearchX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageState } from "../pageState/pageState";

/** Shown for unknown routes and recipes that do not exist. */
export const NotFound: FC = () => {
  const { t } = useTranslation();
  return (
    <PageState
      icon={SearchX}
      title={t("notFound.title")}
      actions={(
        <Link to="/" className={buttonVariants({ variant: "primary" })}>
          {t("actions.backToRecipes")}
        </Link>
      )}
    >
      {t("notFound.description")}
    </PageState>
  );
};
