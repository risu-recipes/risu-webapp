import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageHeader } from "@/components/navigation/pageHeader/pageHeader";

/** Visitors land here, so the header names the app and offers the login; signed-in users get a back button. */
export const DiscoverHeader: FC<{ isVisitor: boolean }> = ({ isVisitor }) => {
  const { t } = useTranslation(["community", "common"]);
  if (!isVisitor) return <PageHeader title={t("discover.title")} onBack={undefined} />;
  return (
    <header className="flex h-14 items-center gap-2 px-5">
      <h1 className="section-title flex-1 truncate">{t("common:appName")}</h1>
      <Link to="/login" className={buttonVariants({ variant: "primary", size: "sm" })}>
        {t("common:actions.logIn")}
      </Link>
    </header>
  );
};
