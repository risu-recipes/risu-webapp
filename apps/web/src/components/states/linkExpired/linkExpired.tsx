import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { AuthPage } from "@/components/auth/authPage/authPage";

interface LinkExpiredProps {
  /** An invite link (ask for a new invite) or a reset link (ask for a new one) */
  kind: "invite" | "reset";
}

/** An invite or reset link that was used, has expired or never worked */
export const LinkExpired: FC<LinkExpiredProps> = ({ kind }) => {
  const { t } = useTranslation("auth");
  return (
    <AuthPage title={t("linkExpired.title")} text={t(`linkExpired.${kind}`)}>
      <div className="flex flex-col gap-2.5">
        {kind === "reset" && (
          <Link to="/forgot-password" className={buttonVariants({ variant: "primary", fullWidth: true })}>
            {t("linkExpired.newResetLink")}
          </Link>
        )}
        <Link to="/login" className={buttonVariants({ variant: kind === "reset" ? "outline" : "primary", fullWidth: true })}>
          {t("backToLogin")}
        </Link>
      </div>
    </AuthPage>
  );
};
