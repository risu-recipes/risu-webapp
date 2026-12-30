import type { FC } from "react";
import { buttonVariants, Card, ListBox } from "@heroui/react";
import { BookOpen, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { listAdminSources } from "@/api/sources";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { PageState } from "@/components/states/pageState/pageState";
import { useAsync } from "@/hooks/useAsync";
import { recipesLine } from "./utils/sourceSummary";

export const Sources: FC = () => {
  const { t } = useTranslation("sources");
  const { data, error, retry } = useAsync(listAdminSources);

  if (error) return <ErrorState onRetry={retry} />;

  const addLink = (
    <Link to="/admin/sources/new" className={buttonVariants({ variant: "primary", fullWidth: Boolean(data?.length) })}>
      <Plus />
      {t("add.button")}
    </Link>
  );
  return (
    <SubPage title={t("title")} backTo="/admin">
      {!data ? (
        <RowsLoading count={2} variant="menu" lead="icon" trailing="chevron" />
      ) : data.length === 0 ? (
        <PageState icon={BookOpen} title={t("emptyTitle")} actions={addLink}>{t("emptyText")}</PageState>
      ) : (
        <>
          <Card className="list-card">
            <ListBox aria-label={t("title")}>
              {data.map((source) => (
                <SettingsRow key={source.key} id={source.key} icon={<BookOpen />} title={source.name} description={source.isShown ? recipesLine(source) : t("off")} href={`/admin/sources/${source.key}`} />
              ))}
            </ListBox>
          </Card>
          {addLink}
        </>
      )}
    </SubPage>
  );
};
