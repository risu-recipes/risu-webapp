import type { FC, ReactNode } from "react";
import { Card, ListBox } from "@heroui/react";
import { Apple, ArrowDownUp, House, KeyRound, Link2, LogOut, Plug, Server, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { Content } from "@/components/layouts/content";
import { Section } from "@/components/layouts/section/section";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { InlineLoading } from "@/components/loading/inlineLoading";
import { useAuth } from "@/contexts/authContext";
import { useInstance } from "@/hooks/useInstance";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { AppSettings } from "./appSettings/appSettings";
import { ProfileCard } from "./profileCard/profileCard";
import { TopRows } from "./topRows/topRows";
import { integrationsOff } from "./utils/features";
import { VisitorSettings } from "./visitorSettings/visitorSettings";

/** A group of rows under a caps label outside the card. */
const Group: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <Section label={label}>
    <Card className="list-card">
      <ListBox aria-label={label}>{children}</ListBox>
    </Card>
  </Section>
);

/** `/settings`: the profile, notifications and cooking history (with admin for admins), then Account, App and Data & connections; log out last. */
export const Settings: FC = () => {
  const { t } = useTranslation("settings");
  const { isAdmin, userLoggedIn, signOut } = useAuth();
  const { instance } = useInstance();
  const loggingOut = useToastAction();
  const off = integrationsOff(instance);
  const turnedOff = (isOff: boolean) => (isOff ? t("index.turnedOff") : undefined);

  if (!userLoggedIn) return <VisitorSettings />;

  // Without a connection the sign-out is no answer of the server but the browser's own error, whose English text says nothing here
  const logOut = () => loggingOut.run(signOut, {
    failure: t("index.logOutFailed"),
    errorMessage: (error, fallback) => (isApiRequestError(error) ? apiErrorMessage(error, fallback) : fallback),
  });

  return (
    <Content pageFooter narrow className="gap-6">
      <h1 className="page-title px-1">{t("title")}</h1>

      <ProfileCard />

      <TopRows isAdmin={isAdmin} />

      <Group label={t("sections.account")}>
        <SettingsRow id="household" icon={<House />} title={t("index.household")} href="/settings/household" />
        <SettingsRow id="account" icon={<UserRound />} title={t("index.account")} href="/settings/account" />
        <SettingsRow id="nutrition" icon={<Apple />} title={t("index.nutrition")} href="/settings/nutrition" />
      </Group>

      <Section label={t("sections.app")}>
        <AppSettings />
      </Section>

      <Group label={t("sections.data")}>
        <SettingsRow id="data" icon={<ArrowDownUp />} title={t("index.data")} href="/settings/data" />
        <SettingsRow id="shared-links" icon={<Link2 />} title={t("index.sharedLinks")} href="/settings/shared-links" />
        <SettingsRow id="mcp" icon={<Server />} title={t("index.mcp")} isDisabled={off.mcp} description={turnedOff(off.mcp)} href="/settings/mcp" />
        <SettingsRow id="api-keys" icon={<KeyRound />} title={t("index.apiKeys")} isDisabled={off.apiKeys} description={turnedOff(off.apiKeys)} href="/settings/api-keys" />
        <SettingsRow id="webhooks" icon={<Plug />} title={t("index.webhooks")} isDisabled={off.webhooks} description={turnedOff(off.webhooks)} href="/settings/webhooks" />
      </Group>

      <Card className="list-card">
        <ListBox aria-label={t("index.logOut")}>
          <SettingsRow
            id="log-out"
            variant="danger"
            icon={<LogOut />}
            title={t("index.logOut")}
            isDisabled={loggingOut.isPending}
            end={loggingOut.isPending ? <InlineLoading /> : undefined}
            onPress={() => void logOut()}
          />
        </ListBox>
      </Card>
    </Content>
  );
};
