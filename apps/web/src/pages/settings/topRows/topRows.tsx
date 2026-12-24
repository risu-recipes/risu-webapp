import type { FC } from "react";
import { Card, Chip, ListBox } from "@heroui/react";
import { Bell, CalendarCheck, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { useUnreadNotifications } from "@/hooks/useUnreadNotifications";

/** The card at the top of the settings, for what is looked at rather than set: the notifications with the unread count, the cooking history and, for admins, the admin area. */
export const TopRows: FC<{ isAdmin: boolean }> = ({ isAdmin }) => {
  const { t } = useTranslation("settings");
  const unread = useUnreadNotifications();
  const names = [t("index.notifications"), t("index.cookingHistory"), ...(isAdmin ? [t("index.admin")] : [])];
  return (
    <Card className="list-card">
      <ListBox aria-label={names.join(", ")}>
        <SettingsRow
          id="notifications"
          icon={<Bell />}
          title={t("index.notifications")}
          aria-label={unread > 0 ? t("index.notificationsNew", { count: unread }) : undefined}
          end={unread > 0 && <Chip color="accent" size="sm">{unread}</Chip>}
          href="/notifications"
        />
        <SettingsRow id="cooking-history" icon={<CalendarCheck />} title={t("index.cookingHistory")} href="/settings/cooking-history" />
        {isAdmin && <SettingsRow id="admin" icon={<ShieldCheck />} title={t("index.admin")} href="/admin" />}
      </ListBox>
    </Card>
  );
};
