import type { FC } from "react";
import type { LoginView } from "../../../utils/auth/authViews";
import { linkVariants } from "@heroui/react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";

interface LoginFooterProps {
  view: LoginView;
  inviteToken?: string;
}

/** Under the login: how to get an account, the way to browse without one, and why there is no password form */
export const LoginFooter: FC<LoginFooterProps> = ({ view, inviteToken }) => {
  const { t } = useTranslation("auth");
  const registerTo = inviteToken ? `/register?invite=${encodeURIComponent(inviteToken)}` : "/register";
  return (
    <>
      {!view.showPasswordForm && <p>{t("login.passwordLoginOff")}</p>}
      {view.registerHint === "link" && (
        <p>
          <Trans t={t} i18nKey="login.registerLink" components={{ goto: <Link to={registerTo} className={linkVariants().base()} /> }} />
        </p>
      )}
      {view.registerHint === "inviteOnly" && <p>{t("login.inviteOnly")}</p>}
      {view.registerHint === "closed" && <p>{t("login.registrationClosed")}</p>}
      {view.showBrowseLink && (
        <p>
          <Trans t={t} i18nKey="browse" components={{ goto: <Link to="/" className={linkVariants().base()} /> }} />
        </p>
      )}
    </>
  );
};
