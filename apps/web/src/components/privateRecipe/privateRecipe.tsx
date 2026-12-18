import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useAuth } from "../../contexts/authContext";
import { useLoginPath } from "../../hooks/useLoginPath";
import { PageState } from "../pageState/pageState";

/** Shown for a recipe the viewer may not read; logged-out viewers can log in. */
export const PrivateRecipe: FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const loginPath = useLoginPath();
  return (
    <PageState
      icon={Lock}
      title={t("privateRecipe.title")}
      actions={(
        <>
          {!user && (
            <Link to={loginPath} className={buttonVariants({ variant: "primary" })}>
              {t("actions.logIn")}
            </Link>
          )}
          <Link
            to="/"
            className={buttonVariants({ variant: user ? "primary" : "secondary" })}
          >
            {t("actions.backToRecipes")}
          </Link>
        </>
      )}
    >
      {user
        ? t("privateRecipe.description")
        : t("privateRecipe.descriptionLoggedOut")}
    </PageState>
  );
};
