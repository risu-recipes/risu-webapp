import type { Notification } from "@risu/shared/notification";
import type { FC } from "react";
import type { NotificationAction } from "../../utils/notifications/describeNotification";
import type { useNotifications } from "./useNotifications";
import { Button, buttonVariants } from "@heroui/react";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { AsyncButton } from "../../components/asyncButton/asyncButton";
import { formatRelativeTime } from "../../utils/formatRelativeTime";
import { describeNotification, notificationLink } from "../../utils/notifications/describeNotification";
import { JoinDialog } from "../settings/household/joinDialog";
import { NotificationAvatar } from "./notificationAvatar";

type Actions = ReturnType<typeof useNotifications>;

interface NotificationRowProps {
  notification: Notification;
  actions: Actions;
  now: Date;
}

type LinkAction = Extract<NotificationAction, "openReports" | "openWebhooks">;

/** One notification: who and what, when, and the buttons its kind offers. */
export const NotificationRow: FC<NotificationRowProps> = ({ notification, actions, now }) => {
  const { t } = useTranslation("notifications");
  const [isJoining, setIsJoining] = useState(false);
  const view = describeNotification(notification);
  const link = notificationLink(notification);
  const isUnread = notification.readAt === null;
  const values = { ...view.values, ...Object.fromEntries(Object.entries(view.translated).map(([name, key]) => [name, t(key)])) };

  const run: Record<NotificationAction, () => Promise<unknown>> = {
    makePublic: () => actions.makePublic(notification as Extract<Notification, { kind: "public_request" }>),
    dismiss: () => actions.remove(notification.id),
    accept: async () => setIsJoining(true),
    decline: () => actions.decline(notification as Extract<Notification, { kind: "household_invite" }>),
    openReports: async () => {},
    openWebhooks: async () => {},
    delete: () => actions.remove(notification.id),
  };
  // Buttons that lead to a page are links, the rest act here
  const linkAction = view.actions.find((action): action is LinkAction => action === "openReports" || action === "openWebhooks");
  const buttons = view.actions.filter((action): action is Exclude<NotificationAction, LinkAction | "delete"> => action !== "delete" && action !== "openReports" && action !== "openWebhooks");

  return (
    <li className={`list-row items-start px-4 py-3.5 ${isUnread ? "" : "text-muted"}`}>
      {isUnread ? (
        <Button isIconOnly variant="ghost" className="relative shrink-0 overflow-visible" aria-label={t("markReadUnread")} isDisabled={actions.isPending} onPress={() => void actions.markRead(notification.id)}>
          <NotificationAvatar name={view.personName} />
          <span aria-hidden className="bg-accent ring-surface absolute -top-0.5 -right-0.5 size-3 rounded-full ring-2" />
        </Button>
      ) : (
        <NotificationAvatar name={view.personName} />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p>
          <Trans
            t={t}
            i18nKey={view.textKey}
            values={values}
            components={{
              b: <b className="text-foreground" />,
              recipe: link ? <Link to={link} className="text-link" /> : <b className="text-foreground" />,
            }}
          />
        </p>
        <p className="hint">{formatRelativeTime(notification.createdAt, now)}</p>
        {(buttons.length > 0 || linkAction) && (
          <div className="flex flex-wrap gap-2 pt-1">
            {buttons.map((action, index) => (
              <AsyncButton key={action} variant={index === 0 ? "primary" : "secondary"} isDisabled={actions.isPending} onPress={run[action]}>
                {t(`actions.${action}`)}
              </AsyncButton>
            ))}
            {linkAction && link && (
              <Link to={link} className={buttonVariants({ variant: "primary" })}>
                {t(`actions.${linkAction}`)}
              </Link>
            )}
          </div>
        )}
      </div>
      {view.actions.includes("delete") && (
        <AsyncButton isIconOnly size="sm" variant="ghost" aria-label={t("delete")} isDisabled={actions.isPending} onPress={run.delete}>
          <Trash2 />
        </AsyncButton>
      )}
      {notification.kind === "household_invite" && (
        <JoinDialog
          invite={{ invitedBy: notification.data.inviterName, householdName: notification.data.householdName }}
          isOpen={isJoining}
          isPending={actions.isPending}
          onOpenChange={setIsJoining}
          onConfirm={() => {
            setIsJoining(false);
            void actions.accept(notification);
          }}
        />
      )}
    </li>
  );
};
