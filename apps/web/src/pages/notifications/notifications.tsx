import type { FC } from "react";
import { Button, buttonVariants, Card } from "@heroui/react";
import { BellOff, Settings } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { AsyncButton } from "@/components/buttons/asyncButton/asyncButton";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { NotificationRowsLoading } from "@/components/loading/notificationRowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { PageState } from "@/components/states/pageState/pageState";
import { NotificationRow } from "./notificationRow";
import { useNotifications } from "./useNotifications";

/** `/notifications`: what happened for the user, with the actions right in the list. */
export const Notifications: FC = () => {
  const { t } = useTranslation(["notifications", "common"]);
  const notifications = useNotifications();
  const [now] = useState(() => new Date());
  const { items, unread, error, retry } = notifications;

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage
      title={t("title")}
      backTo="/settings"
      headerEnd={(
        <Link to="/settings/notifications" aria-label={t("settings.title")} className={buttonVariants({ isIconOnly: true, variant: "ghost" })}>
          <Settings />
        </Link>
      )}
    >
      {!items ? (
        <NotificationRowsLoading />
      ) : items.length === 0 ? (
        <PageState icon={BellOff} title={t("empty.title")}>
          {t("empty.text")}
        </PageState>
      ) : (
        <>
          <div className="flex items-center justify-between px-1">
            <p className="hint" aria-live="polite">{t("unread", { count: unread })}</p>
            {unread > 0 && (
              <AsyncButton variant="ghost" isDisabled={notifications.isPending} onPress={notifications.markAllRead}>
                {t("markAllRead")}
              </AsyncButton>
            )}
          </div>
          <Card className="list-card">
            <ul aria-label={t("title")}>
              {items.map((notification) => (
                <NotificationRow key={notification.id} notification={notification} actions={notifications} now={now} />
              ))}
            </ul>
          </Card>
          {notifications.hasMore && (
            <Button variant="secondary" isPending={notifications.isLoadingMore} onPress={notifications.showMore}>
              {t("showMore")}
            </Button>
          )}
        </>
      )}
    </SubPage>
  );
};
