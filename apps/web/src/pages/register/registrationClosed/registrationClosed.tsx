import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { AuthPage } from "../../../components/authPage/authPage";
import { Notice } from "../../../components/notice/notice";

interface RegistrationClosedProps {
  /** Needs an invite, or accepts no one at all */
  mode: "inviteOnly" | "closed";
}

export const RegistrationClosed: FC<RegistrationClosedProps> = ({ mode }) => {
  const { t } = useTranslation("auth");
  return (
    <AuthPage withLanguage title={t("registrationClosed.title")}>
      <Notice>{t(`registrationClosed.${mode}`)}</Notice>
      <Link to="/login" className={buttonVariants({ variant: "outline", fullWidth: true })}>
        {t("backToLogin")}
      </Link>
    </AuthPage>
  );
};
