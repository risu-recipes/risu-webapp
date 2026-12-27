import type { FC } from "react";
import { buttonVariants, Surface } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useLoginPath } from "@/hooks/auth/useLoginPath";

export const VisitorLoginTile: FC = () => {
  const { t } = useTranslation();
  const loginPath = useLoginPath();
  return (
    <Surface className="stat-tile flex items-center gap-2">
      <p className="hint min-w-0 flex-1">{t("visitorLogin.text")}</p>
      <Link to={loginPath} className={buttonVariants({ variant: "primary", size: "sm" })}>
        {t("actions.logIn")}
      </Link>
    </Surface>
  );
};
