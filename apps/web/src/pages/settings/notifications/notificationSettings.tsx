import type { NotificationChannels } from "@risu/shared/notification";
import type { FC } from "react";
import { Card, Label, Switch } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../components/errorState/errorState";
import { SwitchRowsLoading } from "../../../components/loading/switchRowsLoading";
import { Notice } from "../../../components/notice/notice";
import { SubPage } from "../../../components/subPage/subPage";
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

  if (error) return <ErrorState onRetry={retry} />;

  const kinds = preferences ? applicableKinds(preferences) : [];
  const isAnyEmailOn = preferences ? kinds.some((kind) => preferences.kinds[kind]?.email) : false;
  const noEmail = preferences?.emailAvailable === false;

  return (
    <SubPage title={t("settings.title")} backTo="/notifications">
      {!preferences ? (
        <SwitchRowsLoading />
      ) : (
        <>
          {noEmail && (
            <Notice status="warning" title={t("settings.noEmailTitle")}>
              {t("settings.noEmailText")}
            </Notice>
          )}
          <Card className="list-card">
            <Switch className="switch--row px-4 py-3" isSelected={isAnyEmailOn} isDisabled={isPending || noEmail} onChange={(value) => void setAllEmail(value)}>
              <Switch.Content>
                <Switch.Control>
                  <Switch.Thumb />
                </Switch.Control>
                <Label className="row-title">{t("settings.emails")}</Label>
              </Switch.Content>
            </Switch>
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
