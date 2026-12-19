import type { FC } from "react";
import { Card, Chip, ListBox } from "@heroui/react";
import { Bell } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { useUnreadNotifications } from "../../../hooks/useUnreadNotifications";

/** The way to the notifications, at the top of the settings, with the unread count. */
export const NotificationsRow: FC = () => {
  const { t } = useTranslation("settings");
  const unread = useUnreadNotifications();
  return (
    <Card className="list-card">
      <ListBox aria-label={t("index.notifications")}>
        <SettingsRow
          id="notifications"
          icon={<Bell />}
          title={t("index.notifications")}
          aria-label={unread > 0 ? t("index.notificationsNew", { count: unread }) : undefined}
          end={unread > 0 && <Chip color="accent" size="sm">{unread}</Chip>}
          href="/notifications"
        />
      </ListBox>
    </Card>
  );
};
