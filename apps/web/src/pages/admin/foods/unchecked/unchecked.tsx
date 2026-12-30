import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { Pager } from "@/pages/admin/pagedList/pager";
import { FoodRow } from "../foodRow";
import { useUnchecked } from "./useUnchecked";

export const Unchecked: FC = () => {
  const { t } = useTranslation("foods");
  const { language, data, error, retry, page, pages, setPage } = useUnchecked();

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("unchecked.title")} backTo="/admin/foods" intro={t("unchecked.intro")}>
      {!data ? (
        <RowsLoading variant="menu" lead="icon" trailing="chevron" />
      ) : data.items.length === 0 ? (
        <p className="hint px-1">{t("unchecked.empty")}</p>
      ) : (
        <Card className="list-card">
          <ListBox aria-label={t("unchecked.title")}>
            {data.items.map((food) => (
              <FoodRow key={food.id} food={food} language={language} />
            ))}
          </ListBox>
        </Card>
      )}
      <Pager page={page} pages={pages} onPage={setPage} />
    </SubPage>
  );
};
