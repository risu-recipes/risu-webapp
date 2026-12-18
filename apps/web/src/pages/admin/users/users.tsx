import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import { Button, Card, ListBox, SearchField } from "@heroui/react";
import { Lock } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../components/errorState/errorState";
import { SectionLoading } from "../../../components/loading/sectionLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useAuth } from "../../../contexts/authContext";
import { useAdminUsers } from "./useAdminUsers";
import { UserRow } from "./userRow";
import { UserSheet } from "./userSheet/userSheet";

/** `/admin/users`: search and page through the users, open one to manage it. */
export const Users: FC = () => {
  const { t } = useTranslation("admin");
  const { user: me } = useAuth();
  const { search, setSearch, page, setPage, pages, data, error, retry, reload } = useAdminUsers();
  // Kept as it was opened: a search or page change reloads the list, which must not close the sheet
  const [opened, setOpened] = useState<AdminUser | null>(null);
  const selected = (opened && data?.items.find((user) => user.id === opened.id)) || opened;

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

      {!data ? (
        <SectionLoading />
      ) : data.items.length === 0 ? (
        <p className="hint px-1">{t("users.empty")}</p>
      ) : (
        <Card className="list-card">
          <ListBox aria-label={t("users.title")}>
            {data.items.map((user) => (
              <UserRow key={user.id} user={user} isSelf={user.id === me?.id} onOpen={() => setOpened(user)} />
            ))}
          </ListBox>
        </Card>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between gap-2">
          <Button variant="secondary" isDisabled={page <= 1} onPress={() => setPage(page - 1)}>
            {t("users.previous")}
          </Button>
          <span className="hint">{t("users.page", { page, pages })}</span>
          <Button variant="secondary" isDisabled={page >= pages} onPress={() => setPage(page + 1)}>
            {t("users.next")}
          </Button>
        </div>
      )}

      <p className="hint flex items-center gap-2 px-1">
        <Lock className="size-4 shrink-0" aria-hidden />
        {t("users.privacy")}
      </p>

      {selected && <UserSheet key={selected.id} user={selected} isSelf={selected.id === me?.id} onClose={() => setOpened(null)} onChanged={reload} />}
    </SubPage>
  );
};
