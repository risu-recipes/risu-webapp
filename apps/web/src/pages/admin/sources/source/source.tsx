import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { BookOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { isApiRequestError } from "@/api/client";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { FormLoading } from "@/components/loading/formLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { PageState } from "@/components/states/pageState/pageState";
import { SourceForm } from "./sourceForm";
import { useSourcePage } from "./useSourcePage";

export const Source: FC = () => {
  const { t } = useTranslation("sources");
  const { key = "" } = useParams();
  const { source, error, retry, reload } = useSourcePage(key);

  if (isApiRequestError(error) && error.status === 404) {
    return (
      <PageState icon={BookOpen} title={t("page.notFoundTitle")} actions={<Link to="/admin/sources" className={buttonVariants({ variant: "primary" })}>{t("page.backToList")}</Link>}>
        {t("page.notFoundText")}
      </PageState>
    );
  }
  if (error) return <ErrorState onRetry={retry} />;
  if (!source) {
    return (
      <SubPage pageFooter={false} title={t("title")} backTo="/admin/sources">
        <FormLoading fields={2} isCard={false} />
      </SubPage>
    );
  }
  return <SourceForm source={source} onSaved={reload} />;
};
