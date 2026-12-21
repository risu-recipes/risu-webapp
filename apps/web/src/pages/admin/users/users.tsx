import type { FC } from "react";
import { Card, ListBox, SearchField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../components/errorState/errorState";
import { RowsLoading } from "../../../components/loading/rowsLoading";
import { Pager } from "../../../components/pager/pager";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { SubPage } from "../../../components/subPage/subPage";
import { useAuth } from "../../../contexts/authContext";
import { useAdminUsers } from "./useAdminUsers";
import { UserRow } from "./userRow";

const withCount = (label: string, count?: number) => (count === undefined ? label : `${label} ${count}`);

/** `/admin/users`: search and page through the users, open one to manage it on its own page. */
export const Users: FC = () => {
  const { t } = useTranslation("admin");
  const { user: me } = useAuth();
  const { search, setSearch, filter, setFilter, counts, page, setPage, pages, data, error, retry } = useAdminUsers();

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("users.title")} backTo="/admin">
      <SearchField fullWidth aria-label={t("users.search")} value={search} onChange={setSearch}>
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder={t("users.search")} />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>

      <SegmentedControl
        label={t("users.filter.label")}
        value={filter ?? "all"}
        onChange={(id) => setFilter(id === "all" ? undefined : id)}
        options={[
          { id: "all", label: withCount(t("users.filter.all"), counts?.all) },
          { id: "admins", label: withCount(t("users.filter.admins"), counts?.admins) },
          { id: "suspended", label: withCount(t("users.filter.suspended"), counts?.suspended) },
        ]}
      />

      {!data ? (
        <RowsLoading variant="menu" lead="avatar" lines={2} trailing="chevron" />
      ) : data.items.length === 0 ? (
        <p className="hint px-1">{search.trim() ? t("users.empty") : t(`users.filter.empty.${filter ?? "all"}`)}</p>
      ) : (
        <Card className="list-card">
          <ListBox aria-label={t("users.title")}>
            {data.items.map((user) => (
              <UserRow key={user.id} user={user} isSelf={user.id === me?.id} />
            ))}
          </ListBox>
        </Card>
      )}

      <Pager page={page} pages={pages} onPage={setPage} />

    </SubPage>
  );
};
