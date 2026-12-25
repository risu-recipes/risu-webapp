import type { NotificationChannels } from "@risu/shared/notification";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { SwitchRowsLoading } from "@/components/loading/switchRowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { Notice } from "@/components/states/notice/notice";
import { useAuth } from "@/contexts/authContext";
import { ChannelSwitch } from "./channelSwitch";
import { applicableKinds, kindHasSubtitle, useNotificationPreferences } from "./useNotificationPreferences";

const CHANNELS: (keyof NotificationChannels)[] = ["inApp", "email"];

/**
 * `/settings/notifications` (the gear of the notifications page): one "Emails" switch for every mail, then each event
 * with a switch for the app and one for email.
 */
export const NotificationSettings: FC = () => {
  const { t } = useTranslation("notifications");
  const { preferences, error, retry, isPending, toggle, setAllEmail } = useNotificationPreferences();
  const { user } = useAuth();

  if (error) return <ErrorState onRetry={retry} />;

  const kinds = preferences ? applicableKinds(preferences) : [];
  const isAnyEmailOn = preferences ? kinds.some((kind) => preferences.kinds[kind]?.email) : false;
  const noServerEmail = preferences?.emailAvailable === false;
  // The server mails only to an address its owner confirmed
  const isUnconfirmed = !noServerEmail && user?.emailVerified === false;
  const noEmail = noServerEmail || isUnconfirmed;

  return (
    <SubPage title={t("settings.title")} backTo="/notifications">
      {!preferences ? (
        <SwitchRowsLoading />
      ) : (
        <>
          {noServerEmail && (
            <Notice status="warning" title={t("settings.noEmailTitle")}>
              {t("settings.noEmailText")}
            </Notice>
          )}
          {isUnconfirmed && (
            <Notice status="warning" title={t("settings.unconfirmedTitle")}>
              <Trans t={t} i18nKey="settings.unconfirmedText" components={{ account: <Link to="/settings/account" className="text-link" /> }} />
            </Notice>
          )}
          <Card className="list-card">
            <SwitchRow
              className="px-4 py-3"
              label={t("settings.emails")}
              isSelected={isAnyEmailOn}
              isDisabled={isPending || noEmail}
              onChange={(value) => void setAllEmail(value)}
            />
          </Card>
          <Card className="list-card">
            <div className="channel-row channel-row--head" aria-hidden>
              <span />
              {CHANNELS.map((channel) => <span key={channel}>{t(`settings.column.${channel}`)}</span>)}
            </div>
            <ul aria-label={t("settings.events")}>
              {kinds.map((kind) => {
                const title = t(`settings.kind.${kind}`);
                return (
                  <li key={kind} className="channel-row">
                    <span className="flex min-w-0 flex-col">
                      <span className="row-title">{title}</span>
                      {kindHasSubtitle(kind) && <span className="hint">{t(`settings.kindText.${kind}`)}</span>}
                    </span>
                    {CHANNELS.map((channel) => (
                      <ChannelSwitch
                        key={channel}
                        label={t(`settings.switchLabel.${channel}`, { kind: title })}
                        isSelected={preferences.kinds[kind]?.[channel] ?? false}
                        isDisabled={isPending || (channel === "email" && noEmail)}
                        onChange={(value) => void toggle(kind, channel, value)}
                      />
                    ))}
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      )}
    </SubPage>
  );
};
