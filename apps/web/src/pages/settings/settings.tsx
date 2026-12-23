import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Apple, ArrowDownUp, BellRing, CalendarCheck, House, KeyRound, Link2, LogOut, Plug, Server, ShieldCheck, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Content } from "../../components/layouts/content";
import { SettingsRow } from "../../components/settingsRow/settingsRow";
import { useAuth } from "../../contexts/authContext";
import { useInstance } from "../../hooks/useInstance";
import { useNutritionProfile } from "../../hooks/useNutritionProfile";
import { integrationsOff } from "../../utils/integrations/features";
import { formatWhole } from "../../utils/numberUtils";
import { AppSettings } from "./appSettings/appSettings";
import { NotificationsRow } from "./notificationsRow/notificationsRow";
import { ProfileCard } from "./profileCard/profileCard";
import { VisitorSettings } from "./visitorSettings/visitorSettings";

export const Settings: FC = () => {
  const { t } = useTranslation("settings");
  const { isAdmin, userLoggedIn, signOut } = useAuth();
  const { instance } = useInstance();
  const off = integrationsOff(instance);
  const { needs } = useNutritionProfile();

  if (!userLoggedIn) return <VisitorSettings />;

  return (
    <Content pageFooter narrow className="gap-6">
      <h1 className="page-title px-1">{t("title")}</h1>

      <ProfileCard />

      <NotificationsRow />

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("sections.personal")}</p>
        <Card className="list-card">
          <ListBox aria-label={t("sections.personal")}>
            <SettingsRow id="household" icon={<House />} title={t("index.household")} href="/settings/household" />
            <SettingsRow id="account" icon={<UserRound />} title={t("index.account")} href="/settings/account" />
            <SettingsRow id="nutrition" icon={<Apple />} title={t("index.nutrition")} description={needs ? t("nutrition.rowDescription", { kcal: formatWhole(needs.kcal) }) : undefined} href="/settings/nutrition" />
            <SettingsRow id="email-notifications" icon={<BellRing />} title={t("index.emailNotifications")} href="/settings/notifications" />
            <SettingsRow id="cooking-history" icon={<CalendarCheck />} title={t("index.cookingHistory")} href="/settings/cooking-history" />
            <SettingsRow id="data" icon={<ArrowDownUp />} title={t("index.data")} href="/settings/data" />
          </ListBox>
        </Card>
      </section>

      {isAdmin && (
        <section className="flex flex-col gap-2">
          <p className="section-label px-1">{t("sections.administration")}</p>
          <Card className="list-card">
            <ListBox aria-label={t("sections.administration")}>
              <SettingsRow id="admin" icon={<ShieldCheck />} title={t("index.admin")} href="/admin" />
            </ListBox>
          </Card>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("sections.app")}</p>
        <AppSettings />
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("sections.connections")}</p>
        <Card className="list-card">
          <ListBox aria-label={t("sections.connections")}>
            <SettingsRow id="api-keys" icon={<KeyRound />} title={t("index.apiKeys")} isDisabled={off.apiKeys} description={off.apiKeys ? t("index.turnedOff") : undefined} href="/settings/api-keys" />
            <SettingsRow id="webhooks" icon={<Plug />} title={t("index.webhooks")} isDisabled={off.webhooks} description={off.webhooks ? t("index.turnedOff") : undefined} href="/settings/webhooks" />
            <SettingsRow id="mcp" icon={<Server />} title={t("index.mcp")} isDisabled={off.mcp} description={off.mcp ? t("index.turnedOff") : undefined} href="/settings/mcp" />
            <SettingsRow id="shared-links" icon={<Link2 />} title={t("index.sharedLinks")} href="/settings/shared-links" />
          </ListBox>
        </Card>
      </section>

      <Card className="list-card">
        <ListBox aria-label={t("index.logOut")}>
          <SettingsRow id="log-out" variant="danger" icon={<LogOut />} title={t("index.logOut")} onPress={() => void signOut()} />
        </ListBox>
      </Card>
    </Content>
  );
};
