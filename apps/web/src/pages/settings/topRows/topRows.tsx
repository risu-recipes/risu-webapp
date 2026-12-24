import type { FC } from "react";
import { Card, Chip, ListBox } from "@heroui/react";
import { Bell, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { useUnreadNotifications } from "../../../hooks/useUnreadNotifications";

/** The card at the top of the settings: the notifications with the unread count and, for admins, the admin area. */
export const TopRows: FC<{ isAdmin: boolean }> = ({ isAdmin }) => {
  const { t } = useTranslation("settings");
  const unread = useUnreadNotifications();
  return (
    <Card className="list-card">
      <ListBox aria-label={isAdmin ? `${t("index.notifications")}, ${t("index.admin")}` : t("index.notifications")}>
        <SettingsRow
          id="notifications"
          icon={<Bell />}
          title={t("index.notifications")}
          aria-label={unread > 0 ? t("index.notificationsNew", { count: unread }) : undefined}
          end={unread > 0 && <Chip color="accent" size="sm">{unread}</Chip>}
          href="/notifications"
        />
        {isAdmin && <SettingsRow id="admin" icon={<ShieldCheck />} title={t("index.admin")} href="/admin" />}
      </ListBox>
    </Card>
  );
};
