import type { FC } from "react";
import { buttonVariants, Card, ListBox, SearchField } from "@heroui/react";
import { adminFoodFilters } from "@risu/shared/foods/foodApi";
import { Plus, SearchX } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ErrorState } from "../../../components/errorState/errorState";
import { RowsLoading } from "../../../components/loading/rowsLoading";
import { Pager } from "../../../components/pager/pager";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { SubPage } from "../../../components/subPage/subPage";
import { useBlurOnScroll } from "../../../hooks/useBlurOnScroll";
import { FoodRow } from "./foodRow";
import { useAdminFoods } from "./useAdminFoods";

/** `/admin/foods`: search and page through the foods, open one to change it, or go to the names that match none. */
export const Foods: FC = () => {
  const { t } = useTranslation("foods");
  const { language, search, setSearch, isSearch, filter, setFilter, counts, unmatched, page, setPage, pages, data, error, retry } = useAdminFoods();
  const searchRef = useRef<HTMLDivElement>(null);
  useBlurOnScroll(searchRef);

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("list.title")} backTo="/admin">
      {/* `contents` keeps the layout as if the search field stood here alone */}
      <div ref={searchRef} className="contents">
        <SearchField fullWidth aria-label={t("list.search")} value={search} onChange={setSearch}>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder={t("list.search")} />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
      </div>

      <SegmentedControl
        label={t("list.filter.label")}
        value={filter}
        onChange={setFilter}
        options={adminFoodFilters.map((id) => ({ id, label: counts ? t(`list.filterCount.${id}`, { count: counts[id] }) : t(`list.filter.${id}`) }))}
      />

      {unmatched !== undefined && (
        <Card className="list-card">
          <ListBox aria-label={t("unmatched.title")}>
            <SettingsRow id="unmatched" href="/admin/foods/unmatched" icon={<SearchX />} title={t("list.unmatched", { count: unmatched })} description={t("list.unmatchedDescription")} />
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
