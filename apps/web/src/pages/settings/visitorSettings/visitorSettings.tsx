import type { FC } from "react";
import { buttonVariants, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Content } from "../../../components/layouts/content";
import { useInstance } from "../../../hooks/useInstance";
import { AppSettings } from "../appSettings/appSettings";

/** Settings without an account: log in or register, and the same App card (language and theme) */
export const VisitorSettings: FC = () => {
  const { t } = useTranslation(["settings", "common"]);
  const { instance } = useInstance();

  return (
    <Content pageFooter narrow className="gap-6">
      <h1 className="page-title px-1">{t("title")}</h1>

      <Card className="gap-3">
        <h2 className="section-title">{t("visitor.title")}</h2>
        <p className="hint">{t("visitor.text")}</p>
        <Link to="/login" className={buttonVariants({ variant: "primary", fullWidth: true })}>
          {t("common:actions.logIn")}
        </Link>
        {instance?.registration === "open" && (
          <Link to="/register" className={buttonVariants({ variant: "secondary", fullWidth: true })}>
            {t("visitor.createAccount")}
          </Link>
        )}
      </Card>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("sections.app")}</p>
        <AppSettings />
      </section>
    </Content>
  );
};
