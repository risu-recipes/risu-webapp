import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { DatabaseBackup, Flag, LayoutGrid, Mail, ScrollText, Settings, Tags, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { getOverview } from "../../api/admin";
import { ErrorState } from "../../components/errorState/errorState";
import { SectionLoading } from "../../components/loading/sectionLoading";
import { SubPage } from "../../components/subPage/subPage";
import { useAsync } from "../../hooks/useAsync";
import { formatBytes } from "../../utils/admin/formatBytes";
import { SettingsRow } from "../settings/settingsRow/settingsRow";

const Stat: FC<{ label: string; value: string }> = ({ label, value }) => (
  <Card className="gap-1">
    <p className="section-label">{label}</p>
    <p className="stat-value">{value}</p>
  </Card>
);

/** `/admin`: counts of the instance and the way to each admin page. */
export const Admin: FC = () => {
  const { t } = useTranslation(["admin", "settings"]);
  const navigate = useNavigate();
  const { data, error, retry } = useAsync(getOverview);

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("title")} backTo="/settings">
      {data ? (
        <div className="grid grid-cols-2 gap-3">
          <Stat label={t("overview.users")} value={String(data.users)} />
          <Stat label={t("overview.recipes")} value={String(data.recipes)} />
          <Stat label={t("overview.storage")} value={formatBytes(data.storageBytes)} />
          <Stat label={t("overview.version")} value={data.version} />
        </div>
      ) : (
        <SectionLoading />
      )}

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("overview.manage")}</p>
        <Card className="list-card">
          <ListBox aria-label={t("overview.manage")}>
            <SettingsRow id="users" icon={<Users />} title={t("overview.usersLink")} description={t("overview.usersText")} onPress={() => navigate("/admin/users")} />
            <SettingsRow
              id="invites"
              icon={<Mail />}
              title={t("overview.invitesLink")}
              description={data && data.openInvites > 0 ? t("overview.openInvites", { count: data.openInvites }) : t("overview.invitesText")}
              onPress={() => navigate("/admin/invites")}
            />
            <SettingsRow
              id="reports"
              icon={<Flag />}
              title={t("overview.reportsLink")}
              description={data && data.openReports > 0 ? t("overview.openReports", { count: data.openReports }) : t("overview.reportsText")}
              onPress={() => navigate("/admin/reports")}
            />
            <SettingsRow id="backups" icon={<DatabaseBackup />} title={t("overview.backupsLink")} description={t("overview.backupsText")} onPress={() => navigate("/admin/backups")} />
            <SettingsRow id="logs" icon={<ScrollText />} title={t("overview.logsLink")} description={t("overview.logsText")} onPress={() => navigate("/admin/logs")} />
            <SettingsRow id="settings" icon={<Settings />} title={t("overview.settingsLink")} description={t("overview.settingsText")} onPress={() => navigate("/admin/settings")} />
            <SettingsRow id="categories" icon={<LayoutGrid />} title={t("overview.categoriesLink")} description={t("overview.categoriesText")} onPress={() => navigate("/admin/categories")} />
            <SettingsRow id="labels" icon={<Tags />} title={t("overview.labelsLink")} description={t("overview.labelsText")} onPress={() => navigate("/admin/labels")} />
          </ListBox>
        </Card>
      </section>
    </SubPage>
  );
};
