import type { AdminCommunity } from "@risu/shared/community";
import type { FC } from "react";
import { Button, Card, ListBox } from "@heroui/react";
import { Plus, Waypoints } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { listAdminCommunities } from "@/api/communities";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { PageState } from "@/components/states/pageState/pageState";
import { useAsync } from "@/hooks/useAsync";
import { CreateSheet } from "./createSheet";
import { JoinSheet } from "./joinSheet";

/** `/admin/communities`: the communities this server is in, creating one and joining one with an invite. */
export const Communities: FC = () => {
  const { t } = useTranslation("communities");
  const navigate = useNavigate();
  const { data, error, retry } = useAsync(listAdminCommunities);
  const [sheet, setSheet] = useState<"create" | "join" | null>(null);
  const openPage = (community: AdminCommunity) => navigate(`/admin/communities/${community.id}`);
  const sheetProps = (name: "create" | "join") => ({ isOpen: sheet === name, onOpenChange: (open: boolean) => setSheet(open ? name : null) });

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("title")} backTo="/admin">
      {!data ? (
        <RowsLoading count={2} variant="menu" lead="icon" trailing="chevron" />
      ) : data.items.length === 0 ? (
        <PageState
          icon={Waypoints}
          title={t("list.emptyTitle")}
          actions={(
            <>
              <Button variant="secondary" onPress={() => setSheet("join")}>{t("list.join")}</Button>
              <Button variant="primary" onPress={() => setSheet("create")}>{t("list.create")}</Button>
            </>
          )}
        >
          {t("list.emptyText")}
        </PageState>
      ) : (
        <>
          <Card className="list-card">
            <ListBox aria-label={t("title")}>
              {data.items.map((community) => (
                <SettingsRow
                  key={community.id}
                  id={community.id}
                  icon={<Waypoints />}
                  title={community.name}
                  description={t(community.isAdmin ? "list.serversAdmin" : "list.servers", { count: community.members.length })}
                  href={`/admin/communities/${community.id}`}
                />
              ))}
            </ListBox>
          </Card>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" fullWidth onPress={() => setSheet("join")}>{t("list.joinShort")}</Button>
            <Button variant="primary" fullWidth onPress={() => setSheet("create")}>
              <Plus />
              {t("list.createShort")}
            </Button>
          </div>
        </>
      )}
      <CreateSheet {...sheetProps("create")} onCreated={openPage} />
      <JoinSheet {...sheetProps("join")} onJoined={openPage} />
    </SubPage>
  );
};
