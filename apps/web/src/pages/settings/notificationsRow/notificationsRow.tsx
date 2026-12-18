import type { FC } from "react";
import { Card, Chip } from "@heroui/react";
import { Bell, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useUnreadNotifications } from "../../../hooks/useUnreadNotifications";

/** The way to the notifications, at the top of the settings, with the unread count. */
export const NotificationsRow: FC = () => {
  const { t } = useTranslation("settings");
  const unread = useUnreadNotifications();
  return (
    <Card className="list-card">
      <Link to="/notifications" className="list-row px-4 py-3.5" aria-label={unread > 0 ? t("index.notificationsNew", { count: unread }) : t("index.notifications")}>
        <Bell className="text-muted size-5" aria-hidden />
        <span className="row-title flex-1">{t("index.notifications")}</span>
        {unread > 0 && (
          <Chip color="accent" size="sm">
            {unread}
          </Chip>
        )}
        <ChevronRight className="text-muted size-4" aria-hidden />
      </Link>
    </Card>
  );
};
