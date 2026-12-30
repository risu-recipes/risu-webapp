import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { BookOpen, Bot, Carrot, DatabaseBackup, Flag, LayoutGrid, Mail, ScrollText, Settings, Tags, Users, Waypoints } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getOverview } from "@/api/admin";
import { getAdminAi } from "@/api/ai";
import { Section } from "@/components/layouts/section/section";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { StatTilesLoading } from "@/components/loading/statTilesLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAsync } from "@/hooks/useAsync";
import { useInstance } from "@/hooks/useInstance";
import { formatBytes } from "@/utils/formatBytes";

const Stat: FC<{ label: string; value: string }> = ({ label, value }) => (
  <Card className="gap-1">
    <p className="section-label">{label}</p>
    <p className="stat-value">{value}</p>
  </Card>
);

export const Admin: FC = () => {
  const { t } = useTranslation(["admin", "settings", "foods", "communities", "sources", "ai"]);
  const { data, error, retry } = useAsync(getOverview);
  const { data: ai } = useAsync(getAdminAi);
  const { instance } = useInstance();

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
        <StatTilesLoading />
      )}

      <Section label={t("overview.general")}>
        <Card className="list-card">
          <ListBox aria-label={t("overview.general")}>
            <SettingsRow id="settings" icon={<Settings />} title={t("overview.settingsLink")} description={t("overview.settingsText")} href="/admin/settings" />
            <SettingsRow id="categories" icon={<LayoutGrid />} title={t("overview.categoriesLink")} description={t("overview.categoriesText")} href="/admin/categories" />
            <SettingsRow id="labels" icon={<Tags />} title={t("overview.labelsLink")} description={t("overview.labelsText")} href="/admin/labels" />
            <SettingsRow id="foods" icon={<Carrot />} title={t("foods:link.title")} description={t("foods:link.description")} href="/admin/foods" />
            {instance?.communitiesEnabled && (
              <SettingsRow id="communities" icon={<Waypoints />} title={t("communities:link.title")} description={t("communities:link.description")} href="/admin/communities" />
            )}
            <SettingsRow id="sources" icon={<BookOpen />} title={t("sources:link.title")} description={t("sources:link.description")} href="/admin/sources" />
            <SettingsRow id="ai" icon={<Bot />} title={t("ai:admin.title")} end={ai && <span className="row-value">{t(ai.setup?.enabled ? "ai:admin.on" : "ai:admin.off")}</span>} href="/admin/ai" />
          </ListBox>
        </Card>
      </Section>

      <Section label={t("overview.moderation")}>
        <Card className="list-card">
          <ListBox aria-label={t("overview.moderation")}>
            <SettingsRow id="users" icon={<Users />} title={t("overview.usersLink")} description={t("overview.usersText")} href="/admin/users" />
            <SettingsRow
              id="invites"
              icon={<Mail />}
              title={t("overview.invitesLink")}
              description={data && data.openInvites > 0 ? t("overview.openInvites", { count: data.openInvites }) : t("overview.invitesText")}
              href="/admin/invites"
            />
            <SettingsRow
              id="reports"
              icon={<Flag />}
              title={t("overview.reportsLink")}
              description={data && data.openReports > 0 ? t("overview.openReports", { count: data.openReports }) : t("overview.reportsText")}
              href="/admin/reports"
            />
          </ListBox>
        </Card>
      </Section>

      <Section label={t("overview.system")}>
        <Card className="list-card">
          <ListBox aria-label={t("overview.system")}>
            <SettingsRow id="backups" icon={<DatabaseBackup />} title={t("overview.backupsLink")} description={t("overview.backupsText")} href="/admin/backups" />
            <SettingsRow id="logs" icon={<ScrollText />} title={t("overview.logsLink")} description={t("overview.logsText")} href="/admin/logs" />
          </ListBox>
        </Card>
      </Section>
    </SubPage>
  );
};
