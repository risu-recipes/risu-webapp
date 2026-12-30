import type { FC } from "react";
import { buttonVariants, Card, ListBox } from "@heroui/react";
import { maxSearchLength } from "@risu/shared/schemaParts";
import { Plus, SearchX, SquareCheckBig } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { SearchBox } from "@/components/fields/searchBox/searchBox";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useBlurOnScroll } from "@/hooks/useBlurOnScroll";
import { Pager } from "../pagedList/pager";
import { FoodRow } from "./foodRow";
import { foodListFilters, useAdminFoods } from "./useAdminFoods";

export const Foods: FC = () => {
  const { t } = useTranslation("foods");
  const { language, search, setSearch, isSearch, filter, setFilter, counts, unmatched, page, setPage, pages, data, error, retry } = useAdminFoods();
  const searchRef = useRef<HTMLDivElement>(null);
  useBlurOnScroll(searchRef);

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("list.title")} backTo="/admin">
      {/* `contents` keeps the layout as if the search field stood alone */}
      <div ref={searchRef} className="contents">
        <SearchBox label={t("list.search")} value={search} onChange={setSearch} maxLength={maxSearchLength} />
      </div>

      <SegmentedControl
        label={t("list.filter.label")}
        value={filter}
        onChange={setFilter}
        options={foodListFilters.map((id) => ({ id, label: counts ? t(`list.filterCount.${id}`, { count: counts[id] }) : t(`list.filter.${id}`) }))}
      />

      {counts && (
        <Card className="list-card">
          <ListBox aria-label={t("list.toDo")}>
            {unmatched !== undefined && <SettingsRow id="unmatched" href="/admin/foods/unmatched" icon={<SearchX />} title={t("list.unmatched", { count: unmatched })} description={t("list.unmatchedDescription")} />}
            <SettingsRow id="unchecked" href="/admin/foods/unchecked" icon={<SquareCheckBig />} title={t("list.unchecked", { count: counts.unchecked })} description={t("list.uncheckedDescription")} />
          </ListBox>
        </Card>
      )}

      <div className="flex items-center justify-between gap-3 px-1">
        <p className="section-label">{data ? t("list.count", { count: data.total }) : "\u00A0"}</p>
        <Link to="/admin/foods/new" className={buttonVariants({ variant: "secondary", size: "sm" })}>
          <Plus />
          {t("list.add")}
        </Link>
      </div>

      {!data ? (
        <RowsLoading variant="menu" lead="icon" lines={2} trailing="chevron" />
      ) : data.items.length === 0 ? (
        <p className="hint px-1">{isSearch ? t("list.empty") : t(`list.emptyFilter.${filter}`)}</p>
      ) : (
        <Card className="list-card">
          <ListBox aria-label={t("list.title")}>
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
