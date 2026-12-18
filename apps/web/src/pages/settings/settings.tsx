import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Bell, Download, House, KeyRound, Link2, LogOut, Plug, Server, Shield, ShieldCheck, User } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { Content } from "../../components/layouts/content";
import { useAuth } from "../../contexts/authContext";
import { useInstance } from "../../hooks/useInstance";
import { integrationsOff } from "../../utils/integrations/features";
import { AppSettings } from "./appSettings/appSettings";
import { NotificationsRow } from "./notificationsRow/notificationsRow";
import { ProfileCard } from "./profileCard/profileCard";
import { SettingsRow } from "./settingsRow/settingsRow";
import { VisitorSettings } from "./visitorSettings/visitorSettings";

export const Settings: FC = () => {
  const { t } = useTranslation("settings");
  const { isAdmin, userLoggedIn, signOut } = useAuth();
  const navigate = useNavigate();
  const { instance } = useInstance();
  const off = integrationsOff(instance);

  if (!userLoggedIn) return <VisitorSettings />;

  return (
    <Content narrow className="gap-6">
      <h1 className="page-title px-1">{t("title")}</h1>

      <ProfileCard />

      <NotificationsRow />

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("sections.account")}</p>
        <Card className="list-card">
          <ListBox aria-label={t("sections.account")}>
            <SettingsRow id="profile" icon={<User />} title={t("index.profile")} onPress={() => navigate("/settings/profile")} />
            <SettingsRow id="household" icon={<House />} title={t("index.household")} onPress={() => navigate("/settings/household")} />
            <SettingsRow id="security" icon={<Shield />} title={t("index.security")} onPress={() => navigate("/settings/security")} />
            <SettingsRow id="email-notifications" icon={<Bell />} title={t("index.emailNotifications")} onPress={() => navigate("/settings/notifications")} />
          </ListBox>
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("sections.app")}</p>
        <AppSettings />
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("sections.connections")}</p>
        <Card className="list-card">
          <ListBox aria-label={t("sections.connections")}>
            <SettingsRow id="api-keys" icon={<KeyRound />} title={t("index.apiKeys")} isDisabled={off.apiKeys} description={off.apiKeys ? t("index.turnedOff") : undefined} onPress={() => navigate("/settings/api-keys")} />
            <SettingsRow id="webhooks" icon={<Plug />} title={t("index.webhooks")} isDisabled={off.webhooks} description={off.webhooks ? t("index.turnedOff") : undefined} onPress={() => navigate("/settings/webhooks")} />
            <SettingsRow id="mcp" icon={<Server />} title={t("index.mcp")} isDisabled={off.mcp} description={off.mcp ? t("index.turnedOff") : undefined} onPress={() => navigate("/settings/mcp")} />
            <SettingsRow id="shared-links" icon={<Link2 />} title={t("index.sharedLinks")} onPress={() => navigate("/settings/shared-links")} />
          </ListBox>
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("sections.data")}</p>
        <Card className="list-card">
          <ListBox aria-label={t("sections.data")}>
            <SettingsRow id="data" icon={<Download />} title={t("index.data")} onPress={() => navigate("/settings/data")} />
          </ListBox>
        </Card>
      </section>

      {isAdmin && (
        <section className="flex flex-col gap-2">
          <p className="section-label px-1">{t("sections.administration")}</p>
          <Card className="list-card">
            <ListBox aria-label={t("sections.administration")}>
              <SettingsRow id="admin" icon={<ShieldCheck />} title={t("index.admin")} onPress={() => navigate("/admin")} />
            </ListBox>
          </Card>
        </section>
      )}

      <Card className="list-card">
        <ListBox aria-label={t("index.logOut")}>
          <SettingsRow id="log-out" variant="danger" icon={<LogOut />} title={t("index.logOut")} onPress={() => void signOut()} />
        </ListBox>
      </Card>
    </Content>
  );
};
