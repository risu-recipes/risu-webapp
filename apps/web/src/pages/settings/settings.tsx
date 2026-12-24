import type { FC, ReactNode } from "react";
import { Card, ListBox } from "@heroui/react";
import { Apple, ArrowDownUp, Blocks, CalendarCheck, House, Link2, LogOut, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Content } from "../../components/layouts/content";
import { SettingsRow } from "../../components/settingsRow/settingsRow";
import { useAuth } from "../../contexts/authContext";
import { AppSettings } from "./appSettings/appSettings";
import { ProfileCard } from "./profileCard/profileCard";
import { TopRows } from "./topRows/topRows";
import { VisitorSettings } from "./visitorSettings/visitorSettings";

/** A group of rows under a caps label outside the card. */
const Group: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <section className="flex flex-col gap-2">
    <p className="section-label px-1">{label}</p>
    <Card className="list-card">
      <ListBox aria-label={label}>{children}</ListBox>
    </Card>
  </section>
);

/** `/settings`: the profile, notifications (with admin for admins), then You, App and Your data; apps and automations and log out last. */
export const Settings: FC = () => {
  const { t } = useTranslation("settings");
  const { isAdmin, userLoggedIn, signOut } = useAuth();

  if (!userLoggedIn) return <VisitorSettings />;

  return (
    <Content pageFooter narrow className="gap-6">
      <h1 className="page-title px-1">{t("title")}</h1>

      <ProfileCard />

      <TopRows isAdmin={isAdmin} />

      <Group label={t("sections.you")}>
        <SettingsRow id="household" icon={<House />} title={t("index.household")} href="/settings/household" />
        <SettingsRow id="account" icon={<UserRound />} title={t("index.account")} href="/settings/account" />
        <SettingsRow id="nutrition" icon={<Apple />} title={t("index.nutrition")} href="/settings/nutrition" />
        <SettingsRow id="cooking-history" icon={<CalendarCheck />} title={t("index.cookingHistory")} href="/settings/cooking-history" />
      </Group>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("sections.app")}</p>
        <AppSettings />
      </section>

      <Group label={t("sections.data")}>
        <SettingsRow id="data" icon={<ArrowDownUp />} title={t("index.data")} href="/settings/data" />
        <SettingsRow id="shared-links" icon={<Link2 />} title={t("index.sharedLinks")} href="/settings/shared-links" />
      </Group>

      <Card className="list-card">
        <ListBox aria-label={t("index.apps")}>
          <SettingsRow id="apps" icon={<Blocks />} title={t("index.apps")} href="/settings/apps" />
        </ListBox>
      </Card>

      <Card className="list-card">
        <ListBox aria-label={t("index.logOut")}>
          <SettingsRow id="log-out" variant="danger" icon={<LogOut />} title={t("index.logOut")} onPress={() => void signOut()} />
        </ListBox>
      </Card>
    </Content>
  );
};
